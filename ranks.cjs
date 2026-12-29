'use strict'
// Read the six monthly lists published on https://ratings.fide.com/top.phtml.
// Only the displayed rank, name, federation, standard rating field and profile ID
// are retained. The provisional ("Exp.") rating and rank are different columns.
const fs = require('node:fs')
const snapshot = require('node:path').join(__dirname, 'public', 'rankings.json')
const sets = ['open','women','men_rapid','women_rapid','men_blitz','women_blitz']
const months = 'January February March April May June July August September October November December'.split(' ')

function parse(key, html) {
  const heading = html.match(/Top 100 (Players|Women) (\w+) (20\d{2})\s*<\/div>/i)
  if (!heading || !months.includes(heading[2]) || (heading[1]==='Women')!==key.startsWith('women')) throw Error('Missing FIDE list heading')
  const month = heading[3]+'-'+String(months.indexOf(heading[2])+1).padStart(2,'0')
  const rows = []
  const ids = new Set()
  for (const [,row] of html.matchAll(/<tr\b[^>]*>([\s\S]*?)<\/tr>/gi)) {
    const cols = Array.from(row.matchAll(/<td\b[^>]*>([\s\S]*?)<\/td>/gi), x=>x[1].replace(/<[^>]*>/g,'').trim().replace(/\s+/g,' '))
    if (!cols.length) continue
    const [number,raw,fed,points] = cols
    const id = row.match(/href=["']?\/profile\/(\d+)/i)?.[1]
    const rank = +number, elo = +points
    if (!id || ids.has(id) || rank !== rows.length+1 || !raw || raw.length>120 || !/^[A-Z]{3}$/.test(fed) ||
        !Number.isInteger(elo) || elo>3500 || elo<1000 || elo>rows.at(-1)?.elo) throw Error('Unexpected row '+number+' in '+key)
    const name=raw.replace(/&amp;/g,'&').replace(/&#39;|&apos;/g,"'")
    rows.push({id,rank,name,fed,elo})
    ids.add(id)
  }
  if (rows.length!==100) throw Error('Incomplete FIDE list '+key)
  return {month,rows}
}
async function getList(key) {
  const response=await fetch('https://ratings.fide.com/a_top.php?list='+key,{signal:AbortSignal.timeout(14000)})
  if (!response.ok) throw Error('FIDE status '+response.status)
  return parse(key, await response.text())
}
const data = require.main===module ? {} : require(snapshot)
let nextCheck=0,pending
async function update(){
  const failed=[]
  for(let i=0;i<sets.length;i+=2){
    await Promise.all(sets.slice(i,i+2).map(async key=>{
      try {
        const list=await getList(key)
        if(!data[key] || list.month>=data[key].month)data[key]=list
      }catch(err){failed.push(key+': '+err.message)}
    }))
  }
  nextCheck=Date.now()+(failed.length?3600000:86400000)
  return failed
}
module.exports=async function ranks(req,res) {
  if(req.method!=='GET')return res.writeHead(405,{Allow:'GET'}).end()
  if(Date.now()>nextCheck && !pending)pending=update().finally(()=>pending=null)
  // A slow or unavailable upstream never blocks the board or sidebar.
  if(pending)await Promise.race([pending,new Promise(resolve=>setTimeout(resolve,5000))])
  res.writeHead(200,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'private, max-age='+(pending?30:900)})
  res.end(JSON.stringify(data))
}
// Explicit maintenance only. Keep the shipped fallback if any fetch is incomplete.
if(require.main===module) update().then(failed=>{
  if(failed.length)throw Error(failed.join('\n'))
  fs.writeFileSync(snapshot,JSON.stringify(Object.fromEntries(sets.map(key=>[key,data[key]])))+'\n')
  for(const key of sets)console.log(key,data[key].month,data[key].rows.length,data[key].rows[0])
})
