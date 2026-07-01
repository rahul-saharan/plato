export type MsgType =
    | "DAPP_REQUEST"
    | "DAPP_RESOLVE"
    | "DAPP_PENDING_ACK";

export type Msg<T = unknown> = {
    type:     MsgType;
    payload?: T;
};

export type ContentMsg = {
    source:  "PLATO_CONTENT";
    payload: { id: string; method: string; params: unknown[] };
};
