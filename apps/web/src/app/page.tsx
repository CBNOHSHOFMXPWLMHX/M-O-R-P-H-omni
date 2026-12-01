'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  createPublicClient,
  formatUnits,
  getAddress,
  http,
  isAddress,
  parseAbi,
  type Address,
  type Hex,
} from 'viem';

const ORIGIN_ROUTERS: Partial<Record<number, Address>> = {
  11155111: '0x7B9D9Bb65B71Ee98646bb1008bf1574faEA1406E',
  84532: '0x5afCe1A1DcA6C0332D1E044ddbc1D6e26FD659a1',
};
const DEFAULT_DEST_VAULT = '0xc0B23fF2d36b37bd37E502Ad546A61E66Ec5e8d7';

function parseAddress(value: string): Address | undefined {
  const address = value.trim();
  return isAddress(address) ? address : undefined;
}

const VAULT_ABI = parseAbi([
  'function settlementToken() view returns (address)',
  'function totalSettlements() view returns (uint256)',
  'function settlements(uint256) view returns (uint256 originChainId, address sender, address recipient, uint256 amountPaid, uint8 epochMod, uint16 step, uint8 morphSlot, bytes10 rawFrame, uint256 settledAt)',
]);

const ERC20_ABI = parseAbi([
  'function balanceOf(address owner) view returns (uint256)',
]);

interface SettlementItem {
  index: number;
  originChainId: string;
  sender: string;
  recipient: string;
  amountPaid: string;
  epochMod: number;
  step: number;
  morphSlot: number;
  rawFrame: string;
  settledAt: number;
}

declare global {
  interface Window {
    ethereum?: any;
  }
}

export default function MorphOmniDashboard() {
  const [account, setAccount] = useState<string>('');
  const [walletChainId, setWalletChainId] = useState<number | null>(null);

  const [originChainId, setOriginChainId] = useState<number>(
    Number(process.env.NEXT_PUBLIC_ORIGIN_CHAIN_ID || 11155111)
  );
  const [originRouter, setOriginRouter] = useState<string>(
    ORIGIN_ROUTERS[originChainId] || process.env.NEXT_PUBLIC_ORIGIN_ROUTER?.trim() || ''
  );
  const [destRpcUrl, setDestRpcUrl] = useState<string>(
    process.env.NEXT_PUBLIC_DEST_RPC_URL || 'https://sepolia.base.org'
  );
  const [destVault, setDestVault] = useState<string>(
    process.env.NEXT_PUBLIC_DESTINATION_VAULT?.trim() || DEFAULT_DEST_VAULT
  );

  const [morphSlot, setMorphSlot] = useState<number>(0);
  const [step, setStep] = useState<number>(() => Math.floor(Date.now() / 1000) % 60000);

  const [isSending, setIsSending] = useState<boolean>(false);
  const [lastOriginTx, setLastOriginTx] = useState<string>('');
  const [statusMsg, setStatusMsg] = useState<{
    type: 'info' | 'ok' | 'err';
    text: string;
    payload?: string;
  } | null>(null);

  const [mUsdcBalance, setMUsdcBalance] = useState<string>('0.00');
  const [totalCount, setTotalCount] = useState<number>(0);
  const [settlements, setSettlements] = useState<SettlementItem[]>([]);
  const [isSyncing, setIsSyncing] = useState<boolean>(false);

  const wireFrame = useMemo(() => {
    const headerHex = '41';
    const stepClamped = Math.max(0, Math.min(65535, Number(step) || 0));
    const slotClamped = Math.max(0, Math.min(255, Number(morphSlot) || 0));

    const stepHex = stepClamped.toString(16).padStart(4, '0');
    const slotHex = slotClamped.toString(16).padStart(2, '0');

    const shardVal = ((stepClamped * 7919 + slotClamped * 257 + 0x1a2b) & 0xffff) >>> 0;
    const macVal = ((stepClamped * 2654435761) ^ (slotClamped * 40503) ^ 0x9e3779b9) >>> 0;

    const shardHex = shardVal.toString(16).padStart(4, '0');
    const macHex = macVal.toString(16).padStart(8, '0');

    const fullHex = ('0x' + headerHex + stepHex + slotHex + shardHex + macHex) as Hex;

    return {
      fullHex,
      headerHex: '0x' + headerHex,
      stepHex: '0x' + stepHex,
      slotHex: '0x' + slotHex,
      shardHex: '0x' + shardHex,
      macHex: '0x' + macHex,
      payoutUsdc: (slotClamped + 1) * 15,
    };
  }, [step, morphSlot]);

  const connectWallet = async () => {
    if (typeof window === 'undefined' || !window.ethereum) {
      setStatusMsg({
        type: 'err',
        text: 'MetaMask not detected. Open this page inside MetaMask browser.',
      });
      return;
    }

    try {
      const accounts: string[] = await window.ethereum.request({
        method: 'eth_requestAccounts',
      });
      const chainHex: string = await window.ethereum.request({
        method: 'eth_chainId',
      });
      setAccount(accounts[0] || '');
      setWalletChainId(parseInt(chainHex, 16));
      setStatusMsg({ type: 'ok', text: 'MetaMask connected.' });
    } catch (err: any) {
      setStatusMsg({ type: 'err', text: err?.message || 'Wallet connection rejected.' });
    }
  };

  useEffect(() => {
    if (typeof window === 'undefined' || !window.ethereum) return;

    const handleAccounts = (accs: string[]) => setAccount(accs[0] || '');
    const handleChain = (hex: string) => setWalletChainId(parseInt(hex, 16));

    window.ethereum.on?.('accountsChanged', handleAccounts);
    window.ethereum.on?.('chainChanged', handleChain);

    return () => {
      window.ethereum.removeListener?.('accountsChanged', handleAccounts);
      window.ethereum.removeListener?.('chainChanged', handleChain);
    };
  }, []);

  const sendTenByteIntent = async () => {
    let from: unknown = null;
    let to = originRouter;
    const data = wireFrame.fullHex;
    const formatPayload = () => JSON.stringify({ from, to, data }, null, 2);

    setIsSending(true);
    setStatusMsg({ type: 'info', text: 'Checking the wallet and origin transaction...' });

    try {
      const provider = window.ethereum;
      if (!provider) throw new Error('MetaMask provider not found.');

      const freshAccounts: unknown = await provider.request({ method: 'eth_requestAccounts' });
      from = Array.isArray(freshAccounts) ? freshAccounts[0] ?? null : null;
      if (typeof from !== 'string' || !isAddress(from, { strict: false })) {
        setAccount('');
        throw new Error('Invalid from: MetaMask did not return a valid wallet address.');
      }
      const activeAccount = getAddress(from);
      from = activeAccount;
      setAccount(activeAccount);

      const router = parseAddress(to);
      if (!router) throw new Error('Invalid to: enter a valid MorphOriginRouter address.');
      const routerAddress = getAddress(router);
      const expectedRouter = ORIGIN_ROUTERS[originChainId];
      if (expectedRouter && routerAddress !== expectedRouter) {
        throw new Error(`Invalid to: origin chain ${originChainId} requires ${expectedRouter}.`);
      }
      to = routerAddress;

      if (data.length !== 22 || !/^0x[0-9a-fA-F]{20}$/.test(data)) {
        throw new Error('Invalid data: expected a 0x-prefixed, 10-byte hex string.');
      }
      const transaction = { from: activeAccount, to: routerAddress, data };

      const chainHex: string = await provider.request({ method: 'eth_chainId' });
      const currentChain = parseInt(chainHex, 16);
      setWalletChainId(currentChain);

      if (currentChain !== originChainId) {
        await provider.request({
          method: 'wallet_switchEthereumChain',
          params: [{ chainId: '0x' + originChainId.toString(16) }],
        });
        setStatusMsg({
          type: 'info',
          text: 'Switched to the origin chain. Click Send again to submit the transaction.',
          payload: formatPayload(),
        });
        return;
      }

      setStatusMsg({
        type: 'info',
        text: 'Confirm raw 10-byte transaction in MetaMask (0 ETH, no ABI padding)...',
      });
      const txHash = (await provider.request({
        method: 'eth_sendTransaction',
        params: [transaction],
      })) as Hex;

      setLastOriginTx(txHash);
      setStep((s) => (s + 1) % 65535);
      setStatusMsg({
        type: 'ok',
        text: '10-byte frame broadcast! Reactive Network is catching the LOG2 event and settling on destination chain...',
      });
    } catch (err: any) {
      setStatusMsg({
        type: 'err',
        text: err?.message || 'Transaction failed.',
        payload: formatPayload(),
      });
    } finally {
      setIsSending(false);
    }
  };

  const syncDestinationState = useCallback(async () => {
    const vaultAddr = parseAddress(destVault);
    if (!vaultAddr || !destRpcUrl.startsWith('http')) return;

    setIsSyncing(true);
    try {
      const client = createPublicClient({
        transport: http(destRpcUrl),
      });

      const [tokenAddr, totalRaw] = await Promise.all([
        client.readContract({
          address: vaultAddr,
          abi: VAULT_ABI,
          functionName: 'settlementToken',
        }),
        client.readContract({
          address: vaultAddr,
          abi: VAULT_ABI,
          functionName: 'totalSettlements',
        }),
      ]);

      const total = Number(totalRaw);
      setTotalCount(total);

      const balanceAccount = parseAddress(account);
      if (balanceAccount) {
        const bal = await client.readContract({
          address: tokenAddr,
          abi: ERC20_ABI,
          functionName: 'balanceOf',
          args: [balanceAccount],
        });
        setMUsdcBalance(Number(formatUnits(bal, 6)).toFixed(2));
      }

      const fetchCount = Math.min(total, 8);
      const indices: number[] = [];
      for (let i = total - 1; i >= total - fetchCount; i--) {
        indices.push(i);
      }

      const records = await Promise.all(
        indices.map(async (idx) => {
          const res = await client.readContract({
            address: vaultAddr,
            abi: VAULT_ABI,
            functionName: 'settlements',
            args: [BigInt(idx)],
          });
          return {
            index: idx,
            originChainId: res[0].toString(),
            sender: res[1],
            recipient: res[2],
            amountPaid: Number(formatUnits(res[3], 6)).toFixed(2),
            epochMod: Number(res[4]),
            step: Number(res[5]),
            morphSlot: Number(res[6]),
            rawFrame: res[7],
            settledAt: Number(res[8]),
          };
        })
      );

      setSettlements(records);
    } catch {
      // Silent retry
    } finally {
      setIsSyncing(false);
    }
  }, [destVault, destRpcUrl, account]);

  useEffect(() => {
    syncDestinationState();
    const timer = setInterval(syncDestinationState, 4500);
    return () => clearInterval(timer);
  }, [syncDestinationState]);

  const originExplorerBase =
    originChainId === 11155111
      ? 'https://sepolia.etherscan.io/tx/'
      : originChainId === 421614
        ? 'https://sepolia.arbiscan.io/tx/'
        : 'https://sepolia.basescan.org/tx/';

  return (
    <main
      style={{
        minHeight: '100vh',
        backgroundColor: '#07090e',
        color: '#e5e7eb',
        fontFamily: 'ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace',
        padding: '24px 16px',
      }}
    >
      <div style={{ maxWidth: '980px', margin: '0 auto' }}>
        <header
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            flexWrap: 'wrap',
            gap: '12px',
            borderBottom: '1px solid #1f2937',
            paddingBottom: '16px',
            marginBottom: '20px',
          }}
        >
          <div>
            <div style={{ fontSize: '12px', color: '#00e599', letterSpacing: '1px' }}>
              M-O-R-P-H-lab // REACTIVE NETWORK OMNICHAIN ROUTER
            </div>
            <h1 style={{ fontSize: '22px', fontWeight: 700, margin: '4px 0 0 0' }}>
              M-O-R-P-H-omni — 10-Byte Cross-Chain Settlements
            </h1>
          </div>

          <button
            onClick={connectWallet}
            style={{
              backgroundColor: account ? '#111827' : '#00e599',
              color: account ? '#00e599' : '#05070a',
              border: '1px solid #00e599',
              borderRadius: '8px',
              padding: '10px 14px',
              fontSize: '13px',
              fontWeight: 700,
              cursor: 'pointer',
              fontFamily: 'inherit',
            }}
          >
            {account
              ? account.slice(0, 6) + '...' + account.slice(-4) + ' (Chain ' + walletChainId + ')'
              : 'Connect MetaMask'}
          </button>
        </header>

        {statusMsg && (
          <div
            style={{
              padding: '12px 14px',
              borderRadius: '8px',
              marginBottom: '18px',
              fontSize: '13px',
              backgroundColor:
                statusMsg.type === 'err'
                  ? 'rgba(239,68,68,0.14)'
                  : statusMsg.type === 'ok'
                    ? 'rgba(0,229,153,0.12)'
                    : 'rgba(56,189,248,0.12)',
              border:
                statusMsg.type === 'err'
                  ? '1px solid #ef4444'
                  : statusMsg.type === 'ok'
                    ? '1px solid #00e599'
                    : '1px solid #38bdf8',
              color:
                statusMsg.type === 'err'
                  ? '#fca5a5'
                  : statusMsg.type === 'ok'
                    ? '#6ee7b7'
                    : '#7dd3fc',
            }}
          >
            <div>{statusMsg.text}</div>
            {statusMsg.payload && (
              <pre style={{ margin: '6px 0 0', whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>
                {statusMsg.payload}
              </pre>
            )}
            {lastOriginTx && (
              <div style={{ marginTop: '6px' }}>
                Origin Tx:{' '}
                <a
                  href={originExplorerBase + lastOriginTx}
                  target="_blank"
                  rel="noreferrer"
                  style={{ color: '#00e599', textDecoration: 'underline' }}
                >
                  {lastOriginTx.slice(0, 14)}...{lastOriginTx.slice(-10)}
                </a>
              </div>
            )}
          </div>
        )}

        <section
          style={{
            background: '#0f1420',
            border: '1px solid #1f2937',
            borderRadius: '10px',
            padding: '16px',
            marginBottom: '20px',
          }}
        >
          <div style={{ fontSize: '13px', fontWeight: 700, marginBottom: '12px', color: '#9ca3af' }}>
            1. Deployed Testnet Contracts (Origin -&gt; Reactive Lasna -&gt; Destination)
          </div>
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
              gap: '12px',
            }}
          >
            <div>
              <label style={labelStyle}>Origin Chain ID (e.g. 11155111 Sepolia)</label>
              <input
                type="number"
                value={originChainId}
                onChange={(e) => {
                  const chainId = Number(e.target.value);
                  setOriginChainId(chainId);
                  setOriginRouter(ORIGIN_ROUTERS[chainId] ?? '');
                }}
                style={inputStyle}
              />
            </div>
            <div>
              <label style={labelStyle}>MorphOriginRouter (Origin Chain)</label>
              <input
                type="text"
                placeholder="0x..."
                value={originRouter}
                onChange={(e) => setOriginRouter(e.target.value.trim())}
                style={inputStyle}
              />
            </div>
            <div>
              <label style={labelStyle}>Destination RPC (e.g. Base Sepolia)</label>
              <input
                type="text"
                value={destRpcUrl}
                onChange={(e) => setDestRpcUrl(e.target.value.trim())}
                style={inputStyle}
              />
            </div>
            <div>
              <label style={labelStyle}>MorphDestinationVault (Destination)</label>
              <input
                type="text"
                placeholder="0x..."
                value={destVault}
                onChange={(e) => setDestVault(e.target.value.trim())}
                style={inputStyle}
              />
            </div>
          </div>
        </section>

        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))',
            gap: '18px',
            marginBottom: '20px',
          }}
        >
          <section
            style={{
              background: '#0f1420',
              border: '1px solid #1f2937',
              borderRadius: '10px',
              padding: '16px',
            }}
          >
            <div style={{ fontSize: '14px', fontWeight: 700, color: '#38bdf8', marginBottom: '4px' }}>
              2. Origin Chain Trigger (Raw 10 Bytes)
            </div>
            <div style={{ fontSize: '12px', color: '#9ca3af', marginBottom: '14px' }}>
              Bypasses Solidity ABI completely (10B vs 228B standard bridge = -95.6% calldata)
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px', marginBottom: '12px' }}>
              <div>
                <label style={labelStyle}>Polymorphic Slot (Tier)</label>
                <select
                  value={morphSlot}
                  onChange={(e) => setMorphSlot(Number(e.target.value))}
                  style={inputStyle}
                >
                  <option value={0}>Slot 0 -&gt; 15 mUSDC</option>
                  <option value={1}>Slot 1 -&gt; 30 mUSDC</option>
                  <option value={2}>Slot 2 -&gt; 45 mUSDC</option>
                  <option value={3}>Slot 3 -&gt; 60 mUSDC</option>
                </select>
              </div>
              <div>
                <label style={labelStyle}>Evolution Step (uint16)</label>
                <input
                  type="number"
                  value={step}
                  onChange={(e) => setStep(Number(e.target.value))}
                  style={inputStyle}
                />
              </div>
            </div>

            <div
              style={{
                background: '#07090e',
                border: '1px solid #374151',
                borderRadius: '8px',
                padding: '12px',
                marginBottom: '14px',
                fontSize: '12px',
              }}
            >
              <div style={{ color: '#9ca3af', marginBottom: '4px' }}>Raw 10-Byte Wire Frame:</div>
              <div style={{ color: '#00e599', fontWeight: 700, fontSize: '14px', wordBreak: 'break-all' }}>
                {wireFrame.fullHex}
              </div>
              <div style={{ color: '#6b7280', marginTop: '6px' }}>
                Header {wireFrame.headerHex} | Step {wireFrame.stepHex} | Slot {wireFrame.slotHex} |
                Shard {wireFrame.shardHex} | MAC32 {wireFrame.macHex}
              </div>
            </div>

            <button
              onClick={sendTenByteIntent}
              disabled={isSending}
              style={{
                width: '100%',
                backgroundColor: '#0284c7',
                color: '#ffffff',
                border: 'none',
                borderRadius: '8px',
                padding: '12px',
                fontSize: '13px',
                fontWeight: 700,
                cursor: isSending ? 'not-allowed' : 'pointer',
                fontFamily: 'inherit',
              }}
            >
              {isSending
                ? 'Broadcasting 10 Bytes...'
                : 'Send 10-Byte Intent -> Settle ' + wireFrame.payoutUsdc + ' mUSDC'}
            </button>
          </section>

          <section
            style={{
              background: '#0f1420',
              border: '1px solid #1f2937',
              borderRadius: '10px',
              padding: '16px',
              display: 'flex',
              flexDirection: 'column',
              justifyContent: 'space-between',
            }}
          >
            <div>
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  marginBottom: '4px',
                }}
              >
                <span style={{ fontSize: '14px', fontWeight: 700, color: '#00e599' }}>
                  3. Destination Vault (Autonomous Payout)
                </span>
                <span style={{ fontSize: '11px', color: '#6b7280' }}>
                  {isSyncing ? 'Syncing...' : 'Live Poll 4.5s'}
                </span>
              </div>
              <div style={{ fontSize: '12px', color: '#9ca3af', marginBottom: '16px' }}>
                Settled automatically via Reactive Callback Proxy (zero relayers)
              </div>

              <div
                style={{
                  background: '#07090e',
                  border: '1px solid #1f2937',
                  borderRadius: '8px',
                  padding: '16px',
                  marginBottom: '12px',
                }}
              >
                <div style={{ fontSize: '12px', color: '#9ca3af' }}>Your Destination mUSDC Balance</div>
                <div style={{ fontSize: '28px', fontWeight: 700, color: '#00e599', marginTop: '4px' }}>
                  {mUsdcBalance} <span style={{ fontSize: '14px' }}>mUSDC</span>
                </div>
                <div style={{ fontSize: '12px', color: '#6b7280', marginTop: '6px' }}>
                  Total Omnichain Settlements Executed: <strong>{totalCount}</strong>
                </div>
              </div>
            </div>

            <button
              onClick={syncDestinationState}
              style={{
                width: '100%',
                backgroundColor: '#1f2937',
                color: '#e5e7eb',
                border: '1px solid #374151',
                borderRadius: '8px',
                padding: '10px',
                fontSize: '12px',
                fontWeight: 600,
                cursor: 'pointer',
                fontFamily: 'inherit',
              }}
            >
              Refresh Destination Balance Now
            </button>
          </section>
        </div>

        <section
          style={{
            background: '#0f1420',
            border: '1px solid #1f2937',
            borderRadius: '10px',
            padding: '16px',
          }}
        >
          <div style={{ fontSize: '14px', fontWeight: 700, marginBottom: '12px' }}>
            Destination Callback Settlement History (`MorphDestinationVault`)
          </div>

          {settlements.length === 0 ? (
            <div style={{ fontSize: '13px', color: '#6b7280' }}>
              No destination callbacks recorded yet. Send a 10-byte frame to trigger autonomous settlement.
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
              {settlements.map((item) => (
                <div
                  key={item.index}
                  style={{
                    background: '#07090e',
                    border: '1px solid #374151',
                    borderRadius: '8px',
                    padding: '12px',
                    fontSize: '12px',
                  }}
                >
                  <div
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      flexWrap: 'wrap',
                      gap: '8px',
                      marginBottom: '6px',
                    }}
                  >
                    <span style={{ color: '#00e599', fontWeight: 700 }}>
                      Settlement #{item.index} — Paid +{item.amountPaid} mUSDC
                    </span>
                    <span style={{ color: '#38bdf8' }}>10B Frame: {item.rawFrame}</span>
                  </div>
                  <div style={{ color: '#9ca3af' }}>
                    Origin Chain: {item.originChainId} | Sender: {item.sender.slice(0, 8)}... |
                    Recipient: {item.recipient.slice(0, 8)}... | Step #{item.step} | Slot{' '}
                    {item.morphSlot}
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </main>
  );
}

const labelStyle: React.CSSProperties = {
  display: 'block',
  fontSize: '11px',
  color: '#9ca3af',
  marginBottom: '4px',
};

const inputStyle: React.CSSProperties = {
  width: '100%',
  boxSizing: 'border-box',
  backgroundColor: '#07090e',
  color: '#e5e7eb',
  border: '1px solid #374151',
  borderRadius: '6px',
  padding: '8px 10px',
  fontSize: '12px',
  fontFamily: 'inherit',
};
