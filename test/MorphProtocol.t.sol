// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import "../contracts/MorphOriginRouter.sol";

interface Vm {
    function createSelectFork(string calldata urlOrAlias) external returns (uint256);
}

interface IMorphVaultView {
    function callbackProxy() external view returns (address);
    function settlementToken() external view returns (address);
}

interface IERC20Balance {
    function balanceOf(address account) external view returns (uint256);
}

contract MorphProtocolTest {
    Vm internal constant vm = Vm(address(uint160(uint256(keccak256("hevm cheat code")))));
    MorphOriginRouter internal router;

    address internal constant LIVE_VAULT = 0xc0B23fF2d36b37bd37E502Ad546A61E66Ec5e8d7;
    address internal constant BASE_CALLBACK_PROXY = 0xa6eA49Ed671B8a4dfCDd34E36b7a75Ac79B8A5a6;

    function setUp() public {
        router = new MorphOriginRouter();
    }

    function testOriginAccepts10ByteFrameWithLowGas() public {
        bytes memory frame = hex"41000600391a00000008";
        uint256 gasBefore = gasleft();
        (bool ok, ) = address(router).call(frame);
        uint256 gasUsed = gasBefore - gasleft();

        require(ok, "10-byte MIP-001 frame must succeed");
        require(gasUsed < 30000, "Origin execution must stay ultra-low gas");
    }

    function testOriginRejectsInvalidFrameLength() public {
        (bool okShort, ) = address(router).call(hex"410006");
        require(!okShort, "Frames != 10 bytes must revert");

        (bool okLong, ) = address(router).call(new bytes(64));
        require(!okLong, "Bloated ABI payloads must revert");
    }

    function testLiveVaultSecurityAndLiquidityOnBaseSepolia() public {
        vm.createSelectFork("https://sepolia.base.org");

        IMorphVaultView vault = IMorphVaultView(LIVE_VAULT);
        require(vault.callbackProxy() == BASE_CALLBACK_PROXY, "Invalid CallbackProxy binding");

        address token = vault.settlementToken();
        require(token != address(0), "Settlement token not configured");

        uint256 vaultLiquidity = IERC20Balance(token).balanceOf(LIVE_VAULT);
        require(vaultLiquidity > 0, "Vault must hold mUSDC liquidity");

        (bool unauthorizedOk, ) = LIVE_VAULT.call(hex"deadbeef");
        require(!unauthorizedOk, "Unauthorized direct call must be rejected");
    }
}
