// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

interface ISubscriptionService {
    function subscribe(
        uint256 chain_id,
        address _contract,
        uint256 topic_0,
        uint256 topic_1,
        uint256 topic_2,
        uint256 topic_3
    ) external;
}

interface IReactive {
    struct LogRecord {
        uint256 chain_id;
        address _contract;
        uint256 topic_0;
        uint256 topic_1;
        uint256 topic_2;
        uint256 topic_3;
        bytes data;
        uint256 block_number;
        uint256 op_code;
        uint256 block_hash;
        uint256 tx_hash;
        uint256 log_index;
    }

    event Callback(
        uint256 indexed chain_id,
        address indexed _contract,
        uint64 indexed gas_limit,
        bytes payload
    );

    function react(LogRecord calldata log) external;
}

/**
 * @title MorphReactiveHub
 * @author M-O-R-P-H-lab
 * @notice Reactive Smart Contract (RSC) that listens to raw 10-byte MIP-001 logs
 *         emitted by MorphOriginRouter on the origin chain and autonomously triggers
 *         cross-chain settlement callbacks on the destination chain.
 */
contract MorphReactiveHub is IReactive {
    /// @dev Reactive Network system subscription contract
    address private constant SERVICE_ADDR = 0x0000000000000000000000000000000000fffFfF;

    /// @dev Wildcard topic filter for Reactive subscriptions
    uint256 private constant REACTIVE_IGNORE =
        0xa65f96fc951c35ead38878e0f0b7a3c544b6e5dc3b6f122b9ae3f11253d96b6a;

    /// @dev Topic0: MORPH_PACKET_V1
    uint256 public constant MORPH_PACKET_TOPIC =
        0x4d4f5250485f5041434b45545f56310000000000000000000000000000000001;

    uint64 private constant CALLBACK_GAS_LIMIT = 300_000;

    uint256 public immutable originChainId;
    address public immutable originRouter;
    uint256 public immutable destinationChainId;
    address public immutable destinationVault;

    event OmnichainFrameRouted(
        uint256 indexed originChainId,
        address indexed sender,
        uint8 epochMod,
        uint16 step,
        uint8 morphSlot
    );

    constructor(
        uint256 _originChainId,
        address _originRouter,
        uint256 _destinationChainId,
        address _destinationVault
    ) payable {
        originChainId = _originChainId;
        originRouter = _originRouter;
        destinationChainId = _destinationChainId;
        destinationVault = _destinationVault;

        // Subscribe on Reactive Network (skipped inside private ReactVM instance)
        uint256 codeSize;
        assembly {
            codeSize := extcodesize(0x0000000000000000000000000000000000fffFfF)
        }
        if (codeSize > 0) {
            ISubscriptionService(SERVICE_ADDR).subscribe(
                _originChainId,
                _originRouter,
                MORPH_PACKET_TOPIC,
                REACTIVE_IGNORE,
                REACTIVE_IGNORE,
                REACTIVE_IGNORE
            );
        }
    }

    /**
     * @notice Invoked automatically by ReactVM when MorphOriginRouter emits MORPH_PACKET_V1.
     *         Parses the 10-byte wire frame and dispatches a cross-chain Callback for mode 0b01.
     */
    function react(LogRecord calldata log) external override {
        if (log.chain_id != originChainId) return;
        if (log._contract != originRouter) return;
        if (log.topic_0 != MORPH_PACKET_TOPIC) return;
        if (log.data.length != 10) return;

        uint8 header = uint8(log.data[0]);
        uint8 mode = (header >> 6) & 0x03;

        // Only route mode 0b01 (Omnichain / Atomic Payment Intent) across chains
        if (mode != 1) return;

        uint8 epochMod = header & 0x3F;
        uint16 step = (uint16(uint8(log.data[1])) << 8) | uint16(uint8(log.data[2]));
        uint8 morphSlot = uint8(log.data[3]);
        address sender = address(uint160(log.topic_1));

        bytes10 rawFrame;
        assembly {
            rawFrame := calldataload(log.data.offset)
        }

        emit OmnichainFrameRouted(originChainId, sender, epochMod, step, morphSlot);

        // First address arg (address(0)) is automatically overwritten with RVM ID by Reactive Network
        bytes memory payload = abi.encodeWithSignature(
            "onMorphCallback(address,uint256,address,uint8,uint16,uint8,bytes10)",
            address(0),
            log.chain_id,
            sender,
            epochMod,
            step,
            morphSlot,
            rawFrame
        );

        emit Callback(destinationChainId, destinationVault, CALLBACK_GAS_LIMIT, payload);
    }

    receive() external payable {}
}
