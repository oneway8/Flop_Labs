#!/bin/bash
set -e
cd "$(dirname "$0")"

echo "=================================================="
echo " 🛠️ FLOP 단독 에이전트 설정 (프록시 1개 + 지갑 1개)"
echo "=================================================="

read -p "사용할 프록시 URL (예: http://user:pass@ip:port): " PROXY_URL
if [ -z "$PROXY_URL" ]; then
  echo "❌ 프록시 URL이 필요합니다."
  exit 1
fi

echo "{\"proxy\": \"$PROXY_URL\"}" > config.json
chmod 600 config.json
echo "✅ config.json 저장 완료"

if [ ! -f "wallet.pem" ]; then
  echo "[+] 기존 지갑 파일(wallet.pem)이 없으므로 새 독립 Ed25519 지갑을 생성합니다..."
  node -e '
    const fs = require("fs");
    const crypto = require("crypto");
    const { Keyring } = require("@polkadot/keyring");
    const { cryptoWaitReady } = require("@polkadot/util-crypto");
    (async () => {
      await cryptoWaitReady();
      const seed = crypto.randomBytes(32);
      const pair = new Keyring({ type: "ed25519", ss58Format: 42 }).addFromSeed(seed);
      const out = {
        ss58_address: pair.address,
        privateKey: { d: seed.toString("base64url") }
      };
      fs.writeFileSync("wallet.pem", JSON.stringify(out, null, 2), { mode: 0o600 });
      console.log("✅ 새 독립 지갑 생성 완료:", pair.address);
    })();
  '
else
  echo "✅ 기존 wallet.pem 확인됨"
fi

echo "🚀 설정 완료! 이제 ./run.sh 를 실행하면 프록시 1개로 청구 및 추론이 실행됩니다."
