import { ethers } from "ethers";
import type { VaultData } from "../types";

export function generateMnemonic(): string {
    return ethers.Wallet.createRandom().mnemonic!.phrase;
}

export function validateMnemonic(phrase: string): boolean {
    try {
        ethers.Mnemonic.fromPhrase(phrase.trim());
        return true;
    } catch {
        return false;
    }
}

export function deriveWallet(mnemonic: string, index: number): ethers.HDNodeWallet {
    const m = ethers.Mnemonic.fromPhrase(mnemonic.trim());
    return ethers.HDNodeWallet.fromMnemonic(m, `m/44'/60'/0'/0/${index}`);
}

export async function encryptMnemonic(mnemonic: string, password: string): Promise<VaultData> {
    const enc = new TextEncoder();
    const keyMaterial = await crypto.subtle.importKey(
        "raw", enc.encode(password), "PBKDF2", false, ["deriveKey"],
    );
    const salt = crypto.getRandomValues(new Uint8Array(16));
    const key = await crypto.subtle.deriveKey(
        { name: "PBKDF2", salt, iterations: 210_000, hash: "SHA-256" },
        keyMaterial,
        { name: "AES-GCM", length: 256 },
        false,
        ["encrypt"],
    );
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const encrypted = await crypto.subtle.encrypt(
        { name: "AES-GCM", iv },
        key,
        enc.encode(mnemonic),
    );
    return {
        salt: Array.from(salt),
        iv: Array.from(iv),
        data: Array.from(new Uint8Array(encrypted)),
    };
}

export async function decryptMnemonic(vault: VaultData, password: string): Promise<string> {
    const enc = new TextEncoder();
    const keyMaterial = await crypto.subtle.importKey(
        "raw", enc.encode(password), "PBKDF2", false, ["deriveKey"],
    );
    const key = await crypto.subtle.deriveKey(
        { name: "PBKDF2", salt: new Uint8Array(vault.salt), iterations: 210_000, hash: "SHA-256" },
        keyMaterial,
        { name: "AES-GCM", length: 256 },
        false,
        ["decrypt"],
    );
    const decrypted = await crypto.subtle.decrypt(
        { name: "AES-GCM", iv: new Uint8Array(vault.iv) },
        key,
        new Uint8Array(vault.data),
    );
    return new TextDecoder().decode(decrypted);
}
