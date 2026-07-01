import "./nfts.css";
import { ImageOff, Sparkles } from "lucide-react";

const MOCK_NFTS = [
    { id: 1, name: "Cosmic Ape #4821",   collection: "Cosmic Apes",    color: "linear-gradient(135deg, #7c5cfc, #5c8dfc)" },
    { id: 2, name: "Pixel Punk #0042",   collection: "PixelPunks",     color: "linear-gradient(135deg, #f6851b, #f6d01b)" },
    { id: 3, name: "Void Walker #117",   collection: "Void Walkers",   color: "linear-gradient(135deg, #25d695, #5c8dfc)" },
    { id: 4, name: "Neon Cat #9003",     collection: "Neon Creatures",  color: "linear-gradient(135deg, #f05454, #8247E5)" },
];

export default function NFTs() {
    return (
        <div className="nfts-page">
            <div className="nfts-header-row">
                <span className="nfts-title">NFTs</span>
                <span className="nfts-count">{MOCK_NFTS.length} items</span>
            </div>

            <div className="nft-grid">
                {MOCK_NFTS.map(nft => (
                    <div key={nft.id} className="nft-card">
                        <div className="nft-art" style={{ background: nft.color }}>
                            <Sparkles size={28} strokeWidth={1.5} color="rgba(255,255,255,0.7)" />
                        </div>
                        <div className="nft-info">
                            <div className="nft-name">{nft.name}</div>
                            <div className="nft-collection">{nft.collection}</div>
                        </div>
                    </div>
                ))}
            </div>

            <div className="nfts-empty-hint">
                <ImageOff size={14} />
                <span>Import NFTs via contract address</span>
            </div>
        </div>
    );
}
