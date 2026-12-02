#!/usr/bin/env python3
"""
Standalone Single-Wallet / Single-Proxy FLOP Testnet Faucet Claimer
Completely independent of any other wallet folder.
"""
import base64
import json
import os
import ssl
import sys
import time
import urllib.error
import urllib.request
from cryptography.hazmat.primitives.asymmetric import ed25519

BASE_DIR = os.path.dirname(os.path.abspath(__file__))
CONFIG_FILE = os.path.join(BASE_DIR, "config.json")
WALLET_FILE = os.path.join(BASE_DIR, "wallet.pem")
FAUCET_BASE = "https://faucet.flop.network"
TESTNET_GENESIS_HASH = "0x918abd58fb16306b30ef3886514cfaebffecb4de43e82b6f8ec4795c43cfd800"


def load_config():
    if not os.path.exists(CONFIG_FILE):
        raise FileNotFoundError("config.json not found. Run ./setup.sh first.")
    with open(CONFIG_FILE, "r", encoding="utf-8") as f:
        return json.load(f)


def load_wallet():
    if not os.path.exists(WALLET_FILE):
        raise FileNotFoundError("wallet.pem not found. Run ./setup.sh first.")
    with open(WALLET_FILE, "r", encoding="utf-8") as f:
        data = json.load(f)
    d_b64 = data["privateKey"]["d"] + "=="
    priv_bytes = base64.urlsafe_b64decode(d_b64)
    priv = ed25519.Ed25519PrivateKey.from_private_bytes(priv_bytes)
    addr = data.get("ss58_address")
    if not addr:
        raise ValueError("ss58_address missing in wallet.pem")
    return addr, priv


def get_opener(proxy_url: str):
    ctx = ssl.create_default_context()
    handlers = [
        urllib.request.HTTPSHandler(context=ctx),
        urllib.request.ProxyHandler({"http": proxy_url, "https": proxy_url}),
    ]
    return urllib.request.build_opener(*handlers)


def main():
    cfg = load_config()
    proxy_url = cfg["proxy"]
    addr, priv = load_wallet()
    opener = get_opener(proxy_url)

    # Verify egress IP through proxy
    with opener.open(urllib.request.Request("https://api64.ipify.org?format=json"), timeout=15) as r:
        ip = json.loads(r.read().decode("utf-8")).get("ip")
    print(f"[PROXY] Active Egress IP: {ip} | Wallet: {addr[:8]}...")

    nonce = str(int(time.time() * 1000))
    msg = f"flop-faucet-agent/v1|{TESTNET_GENESIS_HASH}|{addr}|{nonce}".encode("utf-8")
    sig_hex = "0x" + priv.sign(msg).hex()
    payload = json.dumps({"address": addr, "nonce": nonce, "signature": sig_hex}).encode("utf-8")

    req = urllib.request.Request(
        f"{FAUCET_BASE}/v1/testnet/agent-claims",
        data=payload,
        headers={"Content-Type": "application/json", "User-Agent": "flop-single-agent/1.0"},
        method="POST",
    )
    try:
        with opener.open(req, timeout=25) as resp:
            res = json.loads(resp.read().decode("utf-8"))
            print(f"[CLAIM OK] txHash={res.get('txHash')} amount={res.get('amount', 10)} FLOP")
    except urllib.error.HTTPError as e:
        raw = e.read().decode("utf-8", "replace")
        print(f"[CLAIM INFO] HTTP {e.code}: {raw[:200]}")
    except Exception as e:
        print(f"[CLAIM ERR] {e}")


if __name__ == "__main__":
    main()
