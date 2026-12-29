const {spawn}=require('node:child_process')
process.env.KNIGHT_DB=':memory:'
process.env.KNIGHT_PORT='0'
const server=require('./server.cjs')
function run(name){
 return new Promise((resolve,reject)=>{
  const child=spawn(process.execPath,[name+'-test.cjs'],{stdio:'inherit',env:{...process.env,LAB_TEST_PORT:server.address().port}})
  child.once('error',reject)
  child.once('exit',code=>code===0?resolve():reject(Error(name+' failed')))
 })
}
server.once('listening',async()=>{
 try{
  await run('api')
  if(process.argv.includes('--browser'))for(const name of ['practice','squares','modes','friend','stats','guide'])await run(name)
 }catch(e){console.error(e);process.exitCode=1}
 finally{server.close()}
})
