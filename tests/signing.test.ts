import { test } from "node:test";
import assert from "node:assert/strict";
import { ethers } from "ethers";
import { deriveWallet } from "../apps/extension/lib/crypto";

const PK   = "0xac0974bec39a17e36ba4a6b4d238ff944bacb478cbed5efcae784d7bf4f2ff80";
const ADDR = "0xf39Fd6e51aad88F6F4ce6aB8827279cffFb92266";
const MNEMONIC = "test test test test test test test test test test test junk";

test("importing a private key yields the expected address", () => {
    assert.equal(new ethers.Wallet(PK).address, ADDR);
});

test("derived account matches the same private key", () => {
    assert.equal(deriveWallet(MNEMONIC, 0).address, ADDR);
    assert.equal(deriveWallet(MNEMONIC, 0).privateKey, PK);
});

test("personal_sign produces a signature recoverable to the signer", async () => {
    const wallet = new ethers.Wallet(PK);
    const message = "Hello from Plato";
    const sig = await wallet.signMessage(message);
    assert.equal(ethers.verifyMessage(message, sig), ADDR);
});

test("eth_sign (raw hash) signature recovers to the signer", () => {
    const wallet = new ethers.Wallet(PK);
    const hash = ethers.id("some payload");
    const sig = wallet.signingKey.sign(hash);
    assert.equal(ethers.recoverAddress(hash, sig), ADDR);
});

test("eth_signTypedData_v4 produces a verifiable EIP-712 signature", async () => {
    const wallet = new ethers.Wallet(PK);
    const domain = { name: "Plato Test", version: "1", chainId: 1 };
    const types  = {
        Message: [
            { name: "content", type: "string" },
            { name: "sender",  type: "address" },
        ],
    };
    const value = { content: "typed data test", sender: ADDR };
    const sig = await wallet.signTypedData(domain, types, value);
    assert.equal(ethers.verifyTypedData(domain, types, value, sig), ADDR);
});

test("a tampered message does not recover to the signer", async () => {
    const wallet = new ethers.Wallet(PK);
    const sig = await wallet.signMessage("original");
    assert.notEqual(ethers.verifyMessage("tampered", sig), ADDR);
});
