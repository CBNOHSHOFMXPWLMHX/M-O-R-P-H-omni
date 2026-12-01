// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

/**
 * @title MorphDestinationVault
 * @author M-O-R-P-H-lab
 * @notice Destination-chain receiver for Reactive Network callbacks triggered by
 *         10-byte MIP-001 frames. Verifies callback proxy and RVM ID authenticity,
 *         enforces step-level replay protection, and records omnichain settlements.
 */
contract MorphDestinationVault {
    address public immutable callbackProxy;
    address public immutable authorizedRvmId;

    struct SettlementRecord {
        uint256 originChainId;
        address sender;
        uint8 epochMod;
        uint16 step;
        uint8 morphSlot;
        bytes10 rawFrame;
        uint256 settledAt;
    }

    mapping(bytes32 => bool) public processedFrames;
    SettlementRecord[] public settlements;

    event OmnichainStealthSettled(
        bytes32 indexed frameId,
        uint256 indexed originChainId,
        address indexed sender,
        uint8 epochMod,
        uint16 step,
        uint8 morphSlot,
        bytes10 rawFrame
    );

    error UnauthorizedCallbackProxy();
    error UnauthorizedRvmId();
    error FrameAlreadySettled();

    constructor(address _callbackProxy, address _authorizedRvmId) {
        callbackProxy = _callbackProxy;
        authorizedRvmId = _authorizedRvmId;
    }

    /**
     * @notice Called by the destination chain's Reactive Callback Proxy.
     * @param rvmId Automatically injected by Reactive Network (deployer of MorphReactiveHub).
     */
    function onMorphCallback(
        address rvmId,
        uint256 originChainId,
        address sender,
        uint8 epochMod,
        uint16 step,
        uint8 morphSlot,
        bytes10 rawFrame
    ) external {
        if (msg.sender != callbackProxy) revert UnauthorizedCallbackProxy();
        if (rvmId != authorizedRvmId) revert UnauthorizedRvmId();

        bytes32 frameId = keccak256(
            abi.encodePacked(originChainId, sender, epochMod, step)
        );
        if (processedFrames[frameId]) revert FrameAlreadySettled();

        processedFrames[frameId] = true;
        settlements.push(
            SettlementRecord({
                originChainId: originChainId,
                sender: sender,
                epochMod: epochMod,
                step: step,
                morphSlot: morphSlot,
                rawFrame: rawFrame,
                settledAt: block.timestamp
            })
        );

        emit OmnichainStealthSettled(
            frameId,
            originChainId,
            sender,
            epochMod,
            step,
            morphSlot,
            rawFrame
        );
    }

    function totalSettlements() external view returns (uint256) {
        return settlements.length;
    }
}
