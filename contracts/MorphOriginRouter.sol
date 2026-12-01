// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

/**
 * @title MorphOriginRouter
 * @author M-O-R-P-H-lab
 * @notice Stateless, ABI-bypassing EVM router compliant with MIP-001.
 *         Accepts raw 10-byte polymorphic frames without function selectors
 *         or 32-byte ABI padding, enforces msg.value == 0, and emits a raw LOG2
 *         event directly consumable by Reactive Network Smart Contracts.
 */
contract MorphOriginRouter {
    /// @dev Topic0: MORPH_PACKET_V1
    bytes32 public constant MORPH_PACKET_TOPIC =
        0x4d4f5250485f5041434b45545f56310000000000000000000000000000000001;

    /// @dev Pure Yul fallback: zero SSTORE, zero ABI overhead, exact wire length validation
    fallback() external payable {
        assembly {
            // 1. Non-custodial guard: revert if msg.value > 0
            if gt(callvalue(), 0) {
                revert(0, 0)
            }

            // 2. Ensure non-empty calldata
            let size := calldatasize()
            if iszero(size) {
                revert(0, 0)
            }

            // 3. Extract top 2 bits (mode) from byte[0]
            let firstByte := byte(0, calldataload(0))
            let mode := and(shr(6, firstByte), 0x03)

            // 4. Validate exact MIP-001 frame sizes per mode
            let valid := 0
            switch mode
            case 0 {
                // mode 0b00: Standard 10-byte polymorphic intent + MAC32
                valid := eq(size, 10)
            }
            case 1 {
                // mode 0b01: Omnichain / atomic 10-byte payment memo + MAC32
                valid := eq(size, 10)
            }
            case 2 {
                // mode 0b10: E2EE free-text payload (18..512 bytes)
                valid := and(iszero(lt(size, 18)), iszero(gt(size, 512)))
            }
            case 3 {
                // mode 0b11: Encrypted dynamic codebook diff (62..1024 bytes)
                valid := and(iszero(lt(size, 62)), iszero(gt(size, 1024)))
            }

            if iszero(valid) {
                revert(0, 0)
            }

            // 5. Copy raw calldata verbatim and emit unpadded LOG2
            calldatacopy(0x00, 0, size)
            log2(
                0x00,
                size,
                0x4d4f5250485f5041434b45545f56310000000000000000000000000000000001,
                caller()
            )
            stop()
        }
    }
}
