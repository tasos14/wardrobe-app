const mail = 'http://127.0.0.1:54324/api/v1';
const found = json(http.get(`${mail}/search?query=${encodeURIComponent(`to:${EMAIL}`)}`).body);
const message = json(http.get(`${mail}/message/${found.messages[0].ID}`).body);

output.code = message.Text.match(/\b\d{6}\b/)[0];
