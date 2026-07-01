const ws = new WebSocket("ws://localhost:5173");

ws.onmessage = (event) => {
    if (event.data === "reload") {
        location.reload();
    }
};