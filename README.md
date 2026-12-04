# M-O-R-P-H-omni — Omnichain Stealth Intent & Cross-Chain Payment Router

> **Built for Reactive Omni Buildathon (DoraHacks)**  
> **Live Dashboard:** [m-o-r-p-h-omni.netlify.app](https://m-o-r-p-h-omni.netlify.app)  
> **Ecosystem:** [M-O-R-P-H-lab](https://github.com/M-O-R-P-H-lab) // **Protocol Standard:** MIP-001 (Polymorphic Calldata Framing)  
> **Stack:** Reactive Network (Reactive Smart Contracts), Solidity `^0.8.24` + Inline Yul Assembly, TypeScript (`@morph-lab/core`)

![Org: M-O-R-P-H-lab](https://img.shields.io/badge/Org-M--O--R--P--H--lab-black?style=for-the-badge)
![Powered by: Reactive Network](https://img.shields.io/badge/Reactive_Network-RSC_Omnichain-00E599?style=for-the-badge)
![Protocol: MIP-001](https://img.shields.io/badge/Spec-MIP--001-purple?style=for-the-badge)
![Origin Gas: 16,572](https://img.shields.io/badge/Origin_Gas-16%2C572_gas-success?style=for-the-badge)
![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg?style=for-the-badge)

---

## 1. Overview

**M-O-R-P-H-omni** combines **Reactive Network's autonomous Reactive Smart Contracts (RSC)** with **M-O-R-P-H-lab's MIP-001 10-byte polymorphic framing** to execute ultra-cheap, unlinkable cross-chain payment intents with **zero centralized relayers** and **~85% less origin gas**.

### Why Reactive Network + MIP-001?
1. **~85% Cheaper Omnichain Triggers:** Traditional cross-chain messaging protocols require bulky ABI-encoded structs (`200+ bytes`) on the origin chain. `MorphOriginRouter` bypasses Solidity ABI decoding completely via inline Yul assembly, accepting raw **10-byte frames** and emitting a raw `LOG2` event (`SSTORE = 0`) in just **16,572 gas** on Ethereum Sepolia.
2. **Autonomous Log-Driven Execution:** Because Reactive Smart Contracts react directly to raw EVM `LOG` records, `MorphReactiveHub` intercepts the 10-byte `MORPH_PACKET_V1` log on the origin chain, validates the `mode 0b01` payment header, and autonomously dispatches a cross-chain `Callback` to the destination chain.
3. **Cross-Chain Traffic Unlinkability:** Using the off-chain `@morph-lab/core` SDK, wire slots permute procedurally (`HKDF-SHA256` + `Fisher-Yates`) after every verified step—preventing observers from correlating repeated cross-chain settlements across different block explorers.

---

## 2. End-to-End Omnichain Architecture

    [User / Smart Account (@morph-lab/core)]
            |
            |  1. Raw 10-byte MIP-001 frame (0x[header][step][slot][shard][mac32])
            v
    [MorphOriginRouter.sol]  (Origin Chain: Ethereum Sepolia / Base Sepolia)
            |  - Pure Yul fallback (no 4B selector, no 32B ABI padding, SSTORE = 0)
            |  - Emits raw LOG2(MORPH_PACKET_V1, msg.sender, 10B_data) in 16,572 gas
            v
    [MorphReactiveHub.sol]   (Reactive Network — Lasna Testnet)
            |  - Subscribes to MORPH_PACKET_V1 logs autonomously
            |  - Filters mode == 0b01 (Omnichain Payment / Settlement Intent)
            |  - Emits Callback(destinationChainId, destinationVault, gasLimit, payload)
            v
    [MorphDestinationVault.sol] (Destination Chain: Base Sepolia)
            |  - Verifies Reactive CallbackProxy & authorized RVM ID
            |  - Prevents replay per (originChainId, sender, epochMod, step)
            |  - Releases isolated ERC-20 mUSDC settlement liquidity on-chain

---

## 3. Gas Benchmark & Scalability Scope

| Execution Path | Calldata Size | Total Gas Used | Efficiency |
| :--- | :--- | :--- | :--- |
| Standard Cross-Chain Bridge Intent | ~228 bytes | ~115,000+ gas | Baseline |
| **M-O-R-P-H Origin Frame (`ETH Sepolia`)** | **10 bytes** | **16,572 gas** | **~85% reduction** |
| **M-O-R-P-H Origin Frame (`Base Sepolia`)** | **10 bytes** | **22,572 gas** | **~80% reduction** |

> **Production Scalability & Hackathon Scope:** In the full **MIP-001** architecture, the 10-byte origin frame operates as a compact routing pointer—allowing full 20-byte recipient resolution and arbitrary settlement amounts to be resolved at the Reactive Hub and destination adapter layers without bloating origin calldata. For this public hackathon deployment, `MorphDestinationVault` uses a streamlined deterministic payout adapter while keeping proprietary `@morph-lab/core` engine internals off-chain.

---

## 4. Token Safety & Vault Security

`MorphDestinationVault` enforces strict on-chain security guarantees to protect settlement liquidity:
- **Callback Authenticity:** Payouts can only be triggered by the official Base Sepolia Reactive `CallbackProxy` (`0xa6eA49Ed671B8a4dfCDd34E36b7a75Ac79B8A5a6`).
- **Authorized Execution Context:** Every cross-chain settlement strictly verifies the bound `authorizedRvmId`, rejecting unauthorized or spoofed callers.
- **Deterministic Replay Protection:** Each `(originChainId, sender, epochMod, step)` tuple is permanently marked on-chain, preventing duplicate payouts or replay attacks.
- **Isolated Vault Liquidity:** Settlement tokens (`mUSDC`) remain locked inside the vault contract and are disbursed strictly upon verified Reactive execution.

---

## 5. Repository Structure

    M-O-R-P-H-omni/
    ├── .github/workflows/
    │   └── deploy.yml                 # Automated Foundry build & deployment verification
    ├── contracts/
    │   ├── MorphOriginRouter.sol      # ABI-bypassing Yul router (10B calldata -> LOG2)
    │   ├── MorphReactiveHub.sol       # Reactive Smart Contract (IReactive log listener)
    │   └── MorphDestinationVault.sol  # Destination chain callback receiver & mUSDC vault
    └── README.md

---

## 6. Deployed Testnet Artifacts & On-Chain Proofs

| Component | Network | Address |
| :--- | :--- | :--- |
| **MorphOriginRouter (Sepolia)** | Ethereum Sepolia (`11155111`) | [`0x7B9D9Bb65B71Ee98646bb1008bf1574faEA1406E`](https://sepolia.etherscan.io/address/0x7B9D9Bb65B71Ee98646bb1008bf1574faEA1406E) |
| **MorphReactiveHub (Latest RSC)** | Reactive Lasna (`5318007`) | [`0xD815455E6B082003F5649Ec180FeFbe1073846c2`](https://lasna.reactscan.net/address/0xD815455E6B082003F5649Ec180FeFbe1073846c2) |
| **MorphDestinationVault (`mUSDC`)** | Base Sepolia (`84532`) | [`0x5afCe1A1DcA6C0332D1E044ddbc1D6e26FD659a1`](https://sepolia.basescan.org/address/0x5afCe1A1DcA6C0332D1E044ddbc1D6e26FD659a1) |
| **Reactive CallbackProxy** | Base Sepolia (`84532`) | [`0xa6eA49Ed671B8a4dfCDd34E36b7a75Ac79B8A5a6`](https://sepolia.basescan.org/address/0xa6eA49Ed671B8a4dfCDd34E36b7a75Ac79B8A5a6) |

### Verified End-to-End Testnet Transactions
* **Origin 10-Byte Intent (`0xeb977a84...8348f93`) on Ethereum Sepolia:**  
  [`https://sepolia.etherscan.io/tx/0xeb977a84585d606c4443eae172613ae40c1f8d084bcc2fad10f012e6b8348f93`](https://sepolia.etherscan.io/tx/0xeb977a84585d606c4443eae172613ae40c1f8d084bcc2fad10f012e6b8348f93)
* **Latest `MorphReactiveHub` Deployment (`0xa8db0d80...77f0a4`) on Lasna:**  
  [`https://lasna.reactscan.net/tx/0xa8db0d801ab920a0e90502af6b7d19fc00112645415a69dc29ae23c95877f0a4`](https://lasna.reactscan.net/tx/0xa8db0d801ab920a0e90502af6b7d19fc00112645415a69dc29ae23c95877f0a4)
* **Autonomous ReactVM Execution & Callback Proof (`REACTIVE EXECUTIONS [1]`, `CALLBACKS [1]`, `STATUS: SUCCESS [CB:1]`):**  
  [`https://lasna.reactscan.net/address/0xD815455E6B082003F5649Ec180FeFbe1073846c2`](https://lasna.reactscan.net/address/0xD815455E6B082003F5649Ec180FeFbe1073846c2)

> **Note on Lasna Testnet Relay:** `MorphReactiveHub` autonomously detects the 10-byte MIP-001 log on Ethereum Sepolia, executes `react()` with `STATUS: SUCCESS [CB:1]`, and emits a valid `Callback` targeting `MorphDestinationVault` on Base Sepolia (`84532`). Final relay delivery on the Lasna testnet is currently affected by an upstream relay configuration error (`Invalid format of Config field 0`).

---

## 7. Deployment Flow (Foundry)

1. **Deploy `MorphOriginRouter.sol`** on the Origin Chain (Ethereum Sepolia `11155111` or Base Sepolia `84532`).
2. **Deploy `MorphDestinationVault.sol`** on the Destination Chain (Base Sepolia `84532`), passing the network's Reactive `CallbackProxy` address (`0xa6eA49Ed671B8a4dfCDd34E36b7a75Ac79B8A5a6`) and authorized RVM ID, and deposit callback gas reserves.
3. **Deploy `MorphReactiveHub.sol`** on Reactive Network (Lasna Testnet) with `(originChainId, originRouter, destinationChainId, destinationVault)` and deposit testnet `lREACT` reserves into the Reactive System Contract (`0x0000000000000000000000000000000000fffFfF`).
4. **Trigger an Omnichain 10-Byte Intent:** Send a raw 10-byte transaction with `mode = 0b01` (first byte `0x41`) to `MorphOriginRouter` and verify the `MORPH_PACKET_V1` event and Reactive subscription on-chain.

---

## License

Built by **M-O-R-P-H-lab** for **Reactive Omni Buildathon**. Released under the **MIT License**.