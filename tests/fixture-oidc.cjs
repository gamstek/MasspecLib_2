const {start} = require('../apps/server/server.cjs')
const cookie = '__Host-masspec-session=fixture'

function fixture(t, state, source) {
  return start(state, source, 0, '127.0.0.1', {
    session: req => req.headers.cookie,
    async verify(value) {
      if (value === cookie) return {status:202,subject:'verified'}
      return {status:value==='__Host-masspec-session=other'?403:401}
    },
    async logout(sid, res) {res.setHeader('Set-Cookie','__Host-masspec-session=; Path=/; Secure; Max-Age=0')},
    close() {}
  })
}
function headers(server) {
  return {cookie, 'X-Masspec-Client':'web', 'Sec-Fetch-Site':'same-origin',
    origin:`http://127.0.0.1:${server.address().port}`, 'Content-Type':'application/json'}
}
async function authenticate(page) {
  await page.context().addCookies([{name:'__Host-masspec-session',value:'fixture',url:'https://127.0.0.1/',secure:true,httpOnly:true}])
}
module.exports = {fixture,headers,authenticate}
