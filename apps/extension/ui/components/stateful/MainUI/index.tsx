import { useState } from "react";
import { ethers } from "ethers";
import { useWallet } from "../../../../store";
import Footer         from "../Footer";
import Header         from "../Header";
import BackupBanner   from "../BackupBanner";
import Dashboard      from "./Dashboard/Dashboard";
import RecentTxns     from "./RecentTxns";
import Settings       from "./Settings";
import TxConfirm,     { type TxRequest }     from "./TxConfirm";
import MsgSign,       { type MsgRequest }    from "./MsgSign";
import TxSign,        { type TxSignRequest } from "./TxSign";
import TxBroadcast,   { type BroadcastData } from "./TxBroadcast";
import ConnectRequest from "./ConnectRequest";
import ChainRequest   from "./ChainRequest";
import WatchAsset     from "./WatchAsset";
import Send           from "./Send";
import Receive        from "./Receive";
import AccountPanel   from "../AccountPanel";
import type { DAppRequest, TokenWithBalance } from "../../../../types";

const ERC20_TRANSFER = "0xa9059cbb";

function buildTxRequest(req: DAppRequest, symbol: string, rpcUrl: string, tokens?: TokenWithBalance[]): TxRequest {
    const tx   = (req.params as Record<string, string>[])[0] ?? {};
    const data = tx.data ?? "";

    if (tokens && data.startsWith(ERC20_TRANSFER) && data.length >= 138) {
        const token = tokens.find(t => t.contractAddress.toLowerCase() === (tx.to ?? "").toLowerCase());
        if (token) {
            const recipient = "0x" + data.slice(34, 74);
            const amount    = parseFloat(ethers.formatUnits(BigInt("0x" + data.slice(74, 138)), token.decimals)).toFixed(4);
            return {
                origin: req.origin, from: tx.from ?? "", fromName: "", to: tx.to ?? "",
                value: "0", symbol, gasEstimate: "~", hexData: data, rpcUrl,
                tokenTransfer: { recipient, amount, tokenSymbol: token.symbol },
            };
        }
    }

    return {
        origin:      req.origin,
        from:        tx.from ?? "",
        fromName:    "",
        to:          tx.to ?? "",
        value:       tx.value ? ethers.formatEther(BigInt(tx.value)) : "0",
        symbol,
        gasEstimate: "~",
        hexData:     data,
        rpcUrl,
    };
}

function buildMsgRequest(req: DAppRequest, fromName: string, from: string): MsgRequest {
    let message = "";
    if (req.method === "eth_sign") {
        const [, hash] = req.params as string[];
        message = hash;
    } else if (req.method === "personal_sign") {
        const [p0] = req.params as string[];
        try { message = ethers.toUtf8String(p0); } catch { message = p0; }
    } else if (req.method === "eth_signTypedData_v4") {
        const [, raw] = req.params as [string, string];
        try {
            const parsed = typeof raw === "string" ? JSON.parse(raw) : raw;
            message = JSON.stringify(parsed, null, 2);
        } catch { message = String(raw); }
    }
    return { origin: req.origin, from, fromName, message, method: req.method };
}

function buildTxSignRequest(req: DAppRequest, symbol: string, fromName: string, from: string): TxSignRequest {
    const tx    = (req.params as Record<string, string>[])[0] ?? {};
    const value = tx.value ? ethers.formatEther(BigInt(tx.value)) : "0";
    return {
        origin:      req.origin,
        from,
        fromName,
        to:          tx.to ?? "",
        value,
        symbol,
        gasEstimate: "~",
        hexData:     tx.data ?? "",
    };
}

const SIGN_METHODS    = new Set(["personal_sign", "eth_sign", "eth_signTypedData_v4"]);
const CONNECT_METHODS = new Set(["eth_requestAccounts", "eth_accounts"]);
const CHAIN_METHODS   = new Set(["wallet_addEthereumChain", "wallet_switchEthereumChain"]);

export default function UI() {
    const {
        accounts, selectedAccount, networks, selectedNetwork, tokens,
        pendingRequests, approveDApp, rejectDApp,
        addNetwork, updateNetwork, removeNetwork, selectNetwork,
        lockWallet, closeNotificationPopup,
    } = useWallet();

    const [active,           setActive]           = useState("home");
    const [broadcast,        setBroadcast]        = useState<BroadcastData | null>(null);
    const [sendOpen,         setSendOpen]         = useState(false);
    const [sendInitTokenId,  setSendInitTokenId]  = useState<string | null>(null);
    const [receiveOpen,      setReceiveOpen]      = useState(false);
    const [manualTx,         setManualTx]         = useState<TxRequest | null>(null);
    const [panelOpen,        setPanelOpen]        = useState(false);

    const account = accounts.find(a => a.address === selectedAccount)
        ?? { name: "Account 1", address: selectedAccount, index: 0 };

    const dapp = pendingRequests[0] ?? null;

    async function handleDAppApprove(gas?: { limit: bigint; price: bigint }) {
        if (!dapp) return;
        const result = await approveDApp(dapp.id, gas);
        if (dapp.method === "eth_sendTransaction" && result.hash) {
            const tx = (dapp.params as Record<string, string>[])[0] ?? {};
            const feeEstimate = useWallet.getState().history.find(t => t.hash === result.hash)?.gasEstimate;
            setBroadcast({
                hash:        result.hash,
                from:        selectedAccount,
                fromName:    account.name,
                to:          tx.to ?? "",
                value:       ethers.formatEther(BigInt(tx.value ?? "0x0")),
                symbol:      selectedNetwork.symbol,
                networkName: selectedNetwork.name,
                explorerUrl: selectedNetwork.explorerUrl,
                rpcUrl:      selectedNetwork.rpcUrl,
                feeEstimate,
            });
        }
    }

    async function handleDAppSign(): Promise<string> {
        if (!dapp) return "";
        const result = await approveDApp(dapp.id);
        return typeof result.result === "string" ? result.result : "";
    }

    async function handleManualSend(
        to: string, amount: string, data: string, gasEstimate: string,
        tokenTransfer?: { recipient: string; amount: string; tokenSymbol: string },
    ) {
        setSendOpen(false);
        setManualTx({
            origin:      "Plato Wallet",
            from:        selectedAccount,
            fromName:    account.name,
            to,
            value:       amount,
            symbol:      selectedNetwork.symbol,
            gasEstimate,
            hexData:     data,
            rpcUrl:      selectedNetwork.rpcUrl,
            tokenTransfer,
        });
    }

    async function handleManualTxConfirm(gas?: { limit: bigint; price: bigint }) {
        if (!manualTx) return;
        try {
            const tt = manualTx.tokenTransfer
                ? { ...manualTx.tokenTransfer, contractAddress: manualTx.to }
                : undefined;
            const hash = await useWallet.getState().sendTx(
                manualTx.to, manualTx.value, manualTx.hexData,
                gas ? { gasLimit: gas.limit, gasPrice: gas.price } : undefined,
                tt,
            );
            const feeEstimate = useWallet.getState().history.find(t => t.hash === hash)?.gasEstimate;
            setManualTx(null);
            setBroadcast({
                hash,
                from:        selectedAccount,
                fromName:    account.name,
                to:          manualTx.to,
                value:       manualTx.value,
                symbol:      selectedNetwork.symbol,
                networkName: selectedNetwork.name,
                explorerUrl: selectedNetwork.explorerUrl,
                rpcUrl:      selectedNetwork.rpcUrl,
                feeEstimate,
            });
        } catch (e) {
            useWallet.getState().setError(String(e));
        }
    }

    return (
        <div className="wallet-app">
            <Header
                network={selectedNetwork}
                networks={networks}
                account={account}
                onNetworkChange={n => selectNetwork(n.id)}
                onOpenAccountPanel={() => setPanelOpen(true)}
                onLock={lockWallet}
            />

            <div className="wallet-content">
                <BackupBanner />
                {active === "home"     && (
                    <Dashboard
                        onSend={() => { setSendInitTokenId(null); setSendOpen(true); }}
                        onSendToken={id => { setSendInitTokenId(id); setSendOpen(true); }}
                        onReceive={() => setReceiveOpen(true)}
                    />
                )}
                {active === "activity" && <RecentTxns />}
                {active === "settings" && (
                    <Settings
                        network={selectedNetwork}
                        account={account}
                        networks={networks}
                        onAddNetwork={addNetwork}
                        onUpdateNetwork={updateNetwork}
                        onRemoveNetwork={removeNetwork}
                    />
                )}
            </div>

            <Footer active={active} onChange={setActive} />

            {/* ── Account Panel (full overlay) ── */}
            {panelOpen && <AccountPanel onClose={() => setPanelOpen(false)} />}

            {/* ── Receive ── */}
            {receiveOpen && <Receive onClose={() => setReceiveOpen(false)} />}

            {/* ── Manual send flow ── */}
            {sendOpen && (
                <Send
                    network={selectedNetwork}
                    account={account}
                    balance={useWallet.getState().balance}
                    initialTokenId={sendInitTokenId ?? undefined}
                    onSend={handleManualSend}
                    onClose={() => { setSendOpen(false); setSendInitTokenId(null); }}
                />
            )}

            {manualTx && (
                <TxConfirm
                    tx={manualTx}
                    onConfirm={handleManualTxConfirm}
                    onReject={() => setManualTx(null)}
                />
            )}

            {/* ── DApp: connection approval ── */}
            {dapp && CONNECT_METHODS.has(dapp.method) && (
                <ConnectRequest
                    req={dapp}
                    account={selectedAccount}
                    accName={account.name}
                    onApprove={handleDAppApprove}
                    onReject={() => rejectDApp(dapp.id)}
                />
            )}

            {/* ── DApp: send transaction ── */}
            {dapp && dapp.method === "eth_sendTransaction" && (
                <TxConfirm
                    tx={buildTxRequest(dapp, selectedNetwork.symbol, selectedNetwork.rpcUrl, tokens)}
                    onConfirm={handleDAppApprove}
                    onReject={() => rejectDApp(dapp.id)}
                />
            )}

            {/* ── DApp: watch / add token ── */}
            {dapp && dapp.method === "wallet_watchAsset" && (
                <WatchAsset
                    req={dapp}
                    onApprove={async () => { await handleDAppApprove(); }}
                    onReject={() => rejectDApp(dapp.id)}
                />
            )}

            {/* ── DApp: sign transaction (returns raw signed hex) ── */}
            {dapp && dapp.method === "eth_signTransaction" && (
                <TxSign
                    req={buildTxSignRequest(dapp, selectedNetwork.symbol, account.name, selectedAccount)}
                    onSign={handleDAppSign}
                    onReject={() => rejectDApp(dapp.id)}
                />
            )}

            {/* ── DApp: add / switch network ── */}
            {dapp && CHAIN_METHODS.has(dapp.method) && (
                <ChainRequest
                    req={dapp}
                    networks={networks}
                    onApprove={handleDAppApprove}
                    onReject={() => rejectDApp(dapp.id)}
                />
            )}

            {/* ── DApp: message / typed-data signing ── */}
            {dapp && SIGN_METHODS.has(dapp.method) && (
                <MsgSign
                    req={buildMsgRequest(dapp, account.name, selectedAccount)}
                    onSign={handleDAppApprove}
                    onReject={() => rejectDApp(dapp.id)}
                />
            )}

            {/* ── TX broadcast result ── */}
            {broadcast && (
                <TxBroadcast
                    data={broadcast}
                    onClose={() => { setBroadcast(null); closeNotificationPopup(); }}
                />
            )}
        </div>
    );
}
