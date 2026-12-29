// Refresh windows/catalog.json from the web app's catalog so the native Windows app and the
// web app share the same real songs, artists, albums, mixes and daily mixes.
const fs = require('fs'), path = require('path'), vm = require('vm');
const src = fs.readFileSync(path.join(__dirname, '..', 'docs', 'catalog.js'), 'utf8');
const data = vm.runInNewContext(src + '\n({catalog,artists,albums,mixes,daily,genres,partyTracks:partyTracks.map(([id,lang,level,styles])=>({id,lang,level,styles}))})');
fs.writeFileSync(path.join(__dirname, 'catalog.json'), JSON.stringify(data));
console.log('catalog.json: ' + data.catalog.length + ' songs, ' + data.artists.length + ' artists, ' + data.mixes.length + ' mixes');
