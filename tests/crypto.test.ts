import { test } from "node:test";
import assert from "node:assert/strict";
import {
    generateMnemonic,
    validateMnemonic,
    deriveWallet,
    encryptMnemonic,
    decryptMnemonic,
} from "../apps/extension/lib/crypto";

const TEST_MNEMONIC = "test test test test test test test test test test test junk";
const TEST_ADDR_0   = "0xf39Fd6e51aad88F6F4ce6aB8827279cffFb92266";
const TEST_ADDR_1   = "0x70997970C51812dc3A010C7d01b50e0d17dc79C8";

test("generateMnemonic produces a valid 12-word phrase", () => {
    const m = generateMnemonic();
    assert.equal(m.trim().split(/\s+/).length, 12);
    assert.equal(validateMnemonic(m), true);
});

test("validateMnemonic rejects garbage", () => {
    assert.equal(validateMnemonic("not a real mnemonic phrase at all"), false);
    assert.equal(validateMnemonic(""), false);
});

test("deriveWallet is deterministic and matches known vectors", () => {
    assert.equal(deriveWallet(TEST_MNEMONIC, 0).address, TEST_ADDR_0);
    assert.equal(deriveWallet(TEST_MNEMONIC, 1).address, TEST_ADDR_1);
    assert.equal(deriveWallet(TEST_MNEMONIC, 0).address, deriveWallet(TEST_MNEMONIC, 0).address);
    assert.notEqual(deriveWallet(TEST_MNEMONIC, 0).address, deriveWallet(TEST_MNEMONIC, 1).address);
});

test("encrypt/decrypt round-trips the mnemonic", async () => {
    const vault = await encryptMnemonic(TEST_MNEMONIC, "correct horse battery staple");
    assert.deepEqual(await decryptMnemonic(vault, "correct horse battery staple") === TEST_MNEMONIC, true);
});

test("encryption uses a random salt and IV each time", async () => {
    const a = await encryptMnemonic(TEST_MNEMONIC, "pw");
    const b = await encryptMnemonic(TEST_MNEMONIC, "pw");
    assert.notDeepEqual(a.salt, b.salt);
    assert.notDeepEqual(a.iv, b.iv);
    assert.notDeepEqual(a.data, b.data);
});

test("decrypt fails with the wrong password", async () => {
    const vault = await encryptMnemonic(TEST_MNEMONIC, "right");
    await assert.rejects(() => decryptMnemonic(vault, "wrong"));
});
