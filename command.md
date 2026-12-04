9572d11da3410d2cc5f95200020af0d1832d36c95e0065b0485ae6c975224d98

Task: Redeploy `MorphReactiveHub` on Reactive Lasna with the correct origin/destination chain arguments and update repository docs.

Context:
- The currently deployed `MorphReactiveHub` (`0xeDb4794ebe89E7dE5be6FaF8AedF44588A6D5752`) was accidentally subscribed to Base Sepolia (84532) instead of Ethereum Sepolia (11155111).
- Do NOT redeploy `MorphOriginRouter` (Sepolia), `MorphDestinationVault` (Base Sepolia), or modify frontend contract addresses.

Step-by-step instructions:
1. Check if Foundry (`forge` and `cast`) is installed. If not, install it on Arch Linux using:
   `sudo pacman -S --noconfirm foundry`
   (Fallback if unavailable in repos: `yay -S --noconfirm foundry-bin` or `curl -L https://foundry.paradigm.xyz | bash && ~/.foundry/bin/foundryup`).

2. Locate `MorphReactiveHub.sol` in this repo and verify its constructor signature is:
   `constructor(uint256 _originChainId, address _originRouter, uint256 _destinationChainId, address _destinationVault) payable`

3. Locate the deployer private key in `.env` (or ask me for it if missing).
   CRITICAL CHECK: Run `cast wallet address --private-key "$PRIVATE_KEY"` and confirm it EXACTLY matches `0x866F778D2e488c966A63eBe4A40B86ebf65D9EE4` (required so the RVM ID matches `MorphDestinationVault` on Base Sepolia). Do not proceed if the address doesn't match.

4. Deploy a new `MorphReactiveHub` to Reactive Lasna using the exact constructor arguments below (drop `--broadcast` only if the installed `forge` version rejects that flag):
   forge create "<PATH_TO>/MorphReactiveHub.sol:MorphReactiveHub" \
     --rpc-url https://lasna-rpc.rnk.dev/ \
     --private-key "$PRIVATE_KEY" \
     --value 0.2ether \
     --broadcast \
     --constructor-args \
       11155111 \
       0x7B9D9Bb65B71Ee98646bb1008bf1574faEA1406E \
       84532 \
       0x5afCe1A1DcA6C0332D1E044ddbc1D6e26FD659a1

5. Verify the deployment receipt via `cast receipt <TX_HASH> --rpc-url https://lasna-rpc.rnk.dev/` and confirm the `Subscribe` event log shows:
   - chain_id = 11155111 (0xaa36a7)
   - _contract = 0x7B9D9Bb65B71Ee98646bb1008bf1574faEA1406E

6. Update `README.md` (and any deployment scripts/docs referencing the old hub):
   - Replace the old `MorphReactiveHub` address `0xeDb4794ebe89E7dE5be6FaF8AedF44588A6D5752` with the newly deployed address.
   - Ensure the proven Ethereum Sepolia tx hash `0x6aad1a27a40e1fe25ba6575de72eeb774ef9ddd7c6787a36ba9cc255350c63f9` (~22,572 gas) is included as on-chain proof.
   - Check `git status` and make sure no private keys or `.env` files are staged.

7. Report back the new `MorphReactiveHub` address, deployment tx hash, and confirmation that the `Subscribe` log targets Sepolia (11155111).