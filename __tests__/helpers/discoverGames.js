const fs = require('fs');
const path = require('path');

function discoverGames() {
  const gamesRoot = path.join(__dirname, '..', '..', 'card-games');
  return fs.readdirSync(gamesRoot, { withFileTypes: true })
    .filter(d => d.isDirectory() && fs.existsSync(path.join(gamesRoot, d.name, 'config', 'cards.js')))
    .map(d => d.name);
}

module.exports = { discoverGames };
