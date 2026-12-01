# M-O-R-P-H-omni — Omnichain Stealth Intent & Cross-Chain Payment Router

> **Built for Reactive Omni Buildathon (DoraHacks)**  
> **Ecosystem:** [M-O-R-P-H-lab](https://github.com/M-O-R-P-H-lab) // **Protocol Standard:** MIP-001 (Polymorphic Calldata Framing)  
> **Stack:** Reactive Network (Reactive Smart Contracts), Solidity + Inline Yul Assembly, TypeScript (`@morph-lab/core`)

![Org: M-O-R-P-H-lab](https://img.shields.io/badge/Org-M--O--R--P--H--lab-black?style=for-the-badge)
![Powered by: Reactive Network](https://img.shields.io/badge/Reactive_Network-RSC_Omnichain-00E599?style=for-the-badge)
![Protocol: MIP-001](https://img.shields.io/badge/Spec-MIP--001-purple?style=for-the-badge)
![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg?style=for-the-badge)

---

## 1. Overview

**M-O-R-P-H-omni** combines **Reactive Network's autonomous Reactive Smart Contracts (RSC)** with **M-O-R-P-H-lab's MIP-001 10-byte polymorphic framing** to execute ultra-cheap, unlinkable cross-chain payment intents with **zero centralized relayers** and **90% less L1/L2 calldata**.

### Why Reactive Network + MIP-001?
1. **90% Cheaper Omnichain Triggers:** Traditional cross-chain messaging protocols require bulky ABI-encoded structs (`200+ bytes`) on the origin chain. `MorphOriginRouter` bypasses Solidity ABI decoding completely via inline Yul assembly, accepting raw **10-byte frames** and emitting a raw `LOG2` event (`SSTORE = 0`).
2. **Autonomous Log-Driven Execution:** Because Reactive Smart Contracts react directly to raw EVM `LOG` records, `MorphReactiveHub` intercepts the 10-byte `MORPH_PACKET_V1` log on the origin chain, validates the `mode 0b01` payment header, and autonomously dispatches a cross-chain `Callback` to the destination chain.
3. **Cross-Chain Traffic Unlinkability:** Using `@morph-lab/core`, wire slots permute procedurally (`HKDF-SHA256` + `Fisher-Yates`) after every verified step—preventing observers from correlating repeated cross-chain settlements across different block explorers.

---

## 2. End-to-End Omnichain Architecture

    [User / Smart Account]
            |
            |  1. Raw 10-byte MIP-001 frame (0x[header][step][slot][shard][mac32])
            v
    [MorphOriginRouter.sol]  (Origin Chain: Sepolia / Arbitrum Sepolia)
            |  - Pure Yul fallback (no 4B selector, no 32B ABI padding, SSTORE = 0)
            |  - Emits raw LOG2(MORPH_PACKET_V1, msg.sender, 10B_data)
            v
    [MorphReactiveHub.sol]   (Reactive Network — Lasna Testnet)
            |  - Subscribes to MORPH_PACKET_V1 logs autonomously
            |  - Filters mode == 0b01 (Omnichain Payment / Settlement Intent)
            |  - Emits Callback(destinationChainId, destinationVault, gasLimit, payload)
            v
    [MorphDestinationVault.sol] (Destination Chain: Base Sepolia / Kopli / Sepolia)
            |  - Verifies Reactive Callback Proxy & authorized RVM ID
            |  - Prevents replay per (originChainId, sender, epochMod, step)
            |  - Finalizes omnichain stealth settlement on-chain

---

## 3. Repository Structure

    M-O-R-P-H-omni/
    ├── contracts/
    │   ├── MorphOriginRouter.sol      # ABI-bypassing Yul router (10B calldata -> LOG2)
    │   ├── MorphReactiveHub.sol       # Reactive Smart Contract (IReactive log listener)
    │   └── MorphDestinationVault.sol  # Destination chain callback receiver & vault
    └── README.md

---

## 4. Deployed Testnet Artifacts

* **Origin Chain (`MorphOriginRouter`):** `<0xOriginRouterAddress>`
* **Reactive Network (`MorphReactiveHub`):** `<0xReactiveHubAddress>`
* **Destination Chain (`MorphDestinationVault`):** `<0xDestinationVaultAddress>`
* **Sample End-to-End Cross-Chain Flow:**
  * Origin 10-Byte Tx: `<0xOriginTxHash>`
  * Reactive `react()` Execution Tx: `<0xReactiveTxHash>`
  * Destination Callback Settlement Tx: `<0xDestinationTxHash>`

---

## 5. Deployment Flow (Foundry / Remix)

1. **Deploy `MorphOriginRouter.sol`** on the Origin Chain (e.g., Ethereum Sepolia `11155111`).
2. **Deploy `MorphDestinationVault.sol`** on the Destination Chain (e.g., Base Sepolia `84532`), passing the network's Reactive Callback Proxy address and your deployer RVM ID.
3. **Deploy `MorphReactiveHub.sol`** on Reactive Network (Lasna Testnet) with `(originChainId, originRouter, destinationChainId, destinationVault)` and fund it with testnet `REACT` to cover callback gas.
4. **Trigger an Omnichain 10-Byte Intent:** Send a raw 10-byte transaction with `mode = 0b01` (first byte `0x41`) to `MorphOriginRouter` and watch Reactive Network settle it automatically on the destination chain.

---

## License

Built by **M-O-R-P-H-lab** for **Reactive Omni Buildathon**. Released under the **MIT License**.
