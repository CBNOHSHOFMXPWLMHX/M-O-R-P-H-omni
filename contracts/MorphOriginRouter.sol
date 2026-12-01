// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

/**
 * @title MorphOriginRouter
 * @author M-O-R-P-H-lab
 * @notice Stateless, ABI-bypassing EVM router compliant with MIP-001.
 */
contract MorphOriginRouter {
    bytes32 public constant MORPH_PACKET_TOPIC =
        0x4d4f5250485f5041434b45545f56310000000000000000000000000000000001;

    receive() external payable {
        revert();
    }

    fallback() external payable {
        assembly {
            if gt(callvalue(), 0) {
                revert(0, 0)
            }

            let size := calldatasize()
            if iszero(size) {
                revert(0, 0)
            }

            let firstByte := byte(0, calldataload(0))
            let mode := and(shr(6, firstByte), 0x03)

            let valid := 0
            switch mode
            case 0 {
                valid := eq(size, 10)
            }
            case 1 {
                valid := eq(size, 10)
            }
            case 2 {
                valid := and(iszero(lt(size, 18)), iszero(gt(size, 512)))
            }
            case 3 {
                valid := and(iszero(lt(size, 62)), iszero(gt(size, 1024)))
            }

            if iszero(valid) {
                revert(0, 0)
            }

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

