# FLOP 테스트넷 자동 에이전트 (초보자용 1분 세팅)

**프록시 1개 + 지갑 1개**를 완전히 분리해서, **테스트넷 FLOP 수령 → AI 추론 전송 → 바우처(Voucher) 적립**까지 자동으로 실행하는 오픈소스 도구입니다.

> **보안 안내**: 내 지갑 파일(`wallet.pem`)과 프록시 설정(`config.json`)은 `.gitignore`로 차단되어 외부에 절대 올라가지 않으며, 본인 컴퓨터에만 안전하게 저장됩니다.

---

## 1. AI 에이전트(ChatGPT / 클로드 등)에게 시키는 방법 (가장 쉬움)

아래 문구를 그대로 복사해서 본인이 쓰는 AI에게 붙여넣으세요:

```text
https://github.com/oneway-8/flop-single-agent 저장소를 내 컴퓨터에 설치하고 실행해 줘.
1. npm install 을 실행해 줘.
2. ./setup.sh 를 실행해서 프록시와 지갑(wallet.pem)을 설정하게 도와줘.
3. ./run.sh 를 실행해서 토큰 수령과 AI 추론 바우처 적립이 자동으로 돌아가게 해줘.
4. 내 wallet.pem 과 config.json 은 절대 외부에 공유하지 말고 내 컴퓨터에만 보관해 줘.
```

---

## 2. 터미널에서 직접 실행하는 방법 (3줄 끝)

```bash
# 1) 다운로드 및 자동 패치 설치
git clone https://github.com/oneway-8/flop-single-agent.git
cd flop-single-agent
npm install

# 2) 프록시 1개 입력 및 새 지갑 자동 생성
./setup.sh

# 3) 자동 수령 + 추론 + 바우처 적립 시작
./run.sh
```

---

## 포함 기능
- **단일 프록시 완전 격리 (`proxy_setup.mjs`)**: 모든 HTTP/HTTPS/RPC/WebSocket 통신이 입력한 프록시 1개만 타도록 강제 (본선 IP 유출 방지)
- **SDK 타임아웃 자동 패치 (`patch_sdk.mjs`)**: `npm install` 시 `@flop-labs/sdk`의 `optimisticOpen` 패치 자동 적용
- **활성 마이너 자동 전환 (`infer.mjs`)**: 응답 가능한 마이너(`ada-02`, `no202`, `q4b-01`, `div-02`)를 순회하며 `0.8 FLOP` 단위로 추론 및 온체인 바우처(`assets.account`) 적립 확인
- **자동 반복 루프 (`run.sh`)**: 파우셋 수령(`claim.py`)과 추론(`infer.mjs`)을 5분 간격으로 자동 반복
