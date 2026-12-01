// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

/**
 * @title MorphTestUSDC
 * @notice Minimal self-contained ERC-20 token minted to MorphDestinationVault
 *         to demonstrate real cross-chain token payouts triggered by 10B frames.
 */
contract MorphTestUSDC {
    string public constant name = "Morph Omnichain USDC";
    string public constant symbol = "mUSDC";
    uint8 public constant decimals = 6;
    uint256 public totalSupply;

    mapping(address => uint256) public balanceOf;

    event Transfer(address indexed from, address indexed to, uint256 value);

    constructor(address initialHolder, uint256 initialSupply) {
        totalSupply = initialSupply;
        balanceOf[initialHolder] = initialSupply;
        emit Transfer(address(0), initialHolder, initialSupply);
    }

    function transfer(address to, uint256 amount) external returns (bool) {
        require(balanceOf[msg.sender] >= amount, "INSUFFICIENT_BALANCE");
        unchecked {
            balanceOf[msg.sender] -= amount;
            balanceOf[to] += amount;
        }
        emit Transfer(msg.sender, to, amount);
        return true;
    }
}

/**
 * @title MorphDestinationVault
 * @author M-O-R-P-H-lab
 * @notice Destination-chain receiver for Reactive Network callbacks triggered by
 *         10-byte MIP-001 frames. Verifies callback proxy & RVM ID authenticity,
 *         prevents step replay, and executes an ERC-20 mUSDC payout automatically.
 */
contract MorphDestinationVault {
    address public immutable callbackProxy;
    address public immutable authorizedRvmId;
    MorphTestUSDC public immutable settlementToken;

    struct SettlementRecord {
        uint256 originChainId;
        address sender;
        address recipient;
        uint256 amountPaid;
        uint8 epochMod;
        uint16 step;
        uint8 morphSlot;
        bytes10 rawFrame;
        uint256 settledAt;
    }

    mapping(bytes32 => bool) public processedFrames;
    mapping(address => address) public peerRecipient;
    SettlementRecord[] public settlements;

    event PeerRecipientUpdated(address indexed sender, address indexed recipient);

    event OmnichainStealthSettled(
        bytes32 indexed frameId,
        uint256 indexed originChainId,
        address indexed sender,
        address recipient,
        uint256 amountPaid,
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
        // Mint 1,000,000 mUSDC liquidity to this vault for autonomous payouts
        settlementToken = new MorphTestUSDC(address(this), 1_000_000 * 1e6);
    }

    /**
     * @notice Optional: bind a specific destination counterparty address for your sender.
     *         If unset, payouts default to authorizedRvmId so 10B frames never revert.
     */
    function setPeerRecipient(address recipient) external {
        peerRecipient[msg.sender] = recipient;
        emit PeerRecipientUpdated(msg.sender, recipient);
    }

    /**
     * @notice Called autonomously by the destination chain's Reactive Callback Proxy.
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

        // Decode payment tier from polymorphic wire slot (slot 0 = 15 mUSDC, slot 1 = 30 mUSDC, etc.)
        uint256 payoutAmount = (uint256(morphSlot) + 1) * 15 * 1e6;
        address recipient = peerRecipient[sender] != address(0)
            ? peerRecipient[sender]
            : authorizedRvmId;

        settlementToken.transfer(recipient, payoutAmount);

        settlements.push(
            SettlementRecord({
                originChainId: originChainId,
                sender: sender,
                recipient: recipient,
                amountPaid: payoutAmount,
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
            recipient,
            payoutAmount,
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

