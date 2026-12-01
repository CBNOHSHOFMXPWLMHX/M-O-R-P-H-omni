# M-O-R-P-H Omni (MIP-001)

**Ultra-compact 10-byte cross-chain payment intent protocol powered by Reactive Smart Contracts.**

- **Live Demo:** https://m-o-r-p-h-omni.netlify.app
- **Execution Flow:** Origin EVM (`MorphOriginRouter`) -> Reactive Network Lasna (`MorphReactiveHub`) -> Destination EVM (`MorphDestinationVault`)

---

## Overview

Traditional cross-chain payment flows rely on heavy ABI-encoded payloads (160–320+ bytes), high origin gas costs, and centralized off-chain relayers. **M-O-R-P-H** compresses an omnichain settlement request into a **10-byte intent frame** (`bytes10`), enabling autonomous cross-chain execution with minimal calldata overhead.

---

## Gas Benchmark

| Execution Path | Payload Size | Total Gas Used | Efficiency |
| :--- | :--- | :--- | :--- |
| Standard Cross-Chain Bridge Intent | ~228 bytes | ~115,000+ gas | Baseline |
| **M-O-R-P-H Origin Frame (`ETH Sepolia`)** | **10 bytes** | **16,572 gas** | **~85% gas reduction** |

---

## Token Safety & Vault Security

`MorphDestinationVault` enforces strict on-chain security guarantees without exposing internal routing logic:
- **Callback Authenticity:** Payouts can only be triggered by the official Base Sepolia Reactive `CallbackProxy` (`0xa6eA49Ed671B8a4dfCDd34E36b7a75Ac79B8A5a6`).
- **Authorized Execution Context:** Every cross-chain settlement strictly verifies the bound `authorizedRvmId`, rejecting external or spoofed callers.
- **Deterministic Replay Protection:** Each processed intent is permanently marked on-chain, preventing duplicate payouts or replay attacks.
- **Isolated Vault Liquidity:** Settlement tokens (`mUSDC`) remain locked in the vault contract and are released strictly upon verified Reactive execution.

---

## Deployed Contracts & On-Chain Proofs

| Component | Network | Address |
| :--- | :--- | :--- |
| **MorphOriginRouter (Sepolia)** | Ethereum Sepolia (`11155111`) | `0x7B9D9Bb65B71Ee98646bb1008bf1574faEA1406E` |
| **MorphOriginRouter (Base)** | Base Sepolia (`84532`) | `0x5afCe1A1DcA6C0332D1E044ddbc1D6e26FD659a1` |
| **MorphReactiveHub (Sepolia -> Base)** | Reactive Lasna (`5318007`) | `0x5afCe1A1DcA6C0332D1E044ddbc1D6e26FD659a1` |
| **MorphReactiveHub (Base -> Base)** | Reactive Lasna (`5318007`) | `0xeDb4794ebe89E7dE5be6FaF8AedF44588A6D5752` |
| **MorphDestinationVault (`mUSDC`)** | Base Sepolia (`84532`) | `0xc0B23fF2d36b37bd37E502Ad546A61E66Ec5e8d7` |

### Verified Transactions
- **10-Byte Origin Intent (`16,572 gas`) on Ethereum Sepolia:**  
  `https://sepolia.etherscan.io/tx/0x6aad1a27a40e1fe25ba6575de72eeb774ef9ddd7c6787a36ba9cc255350c63f9`
- **10-Byte Origin Intent (`22,572 gas`) on Base Sepolia:**  
  `https://sepolia.basescan.org/tx/0xc9266c8ea8c9d87bc5ad5384e91fe6e424141028893fc4500364b81ff5a49356`
- **Reactive Hub Deployment & Event Subscription on Lasna:**  
  `https://lasna.reactscan.net/tx/0xf27c623b8760f3983a012cce9f892b8a60da01bce7c626e771d53aba32c787de`
- **Destination Callback Proxy Gas Deposit on Base Sepolia:**  
  `https://sepolia.basescan.org/tx/0x614dafa112e1bbad9a3b23b1c9fed8bca25cfa86cc88e0e24cc2a9aa71936a28`
