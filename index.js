const { default: makeWASocket, useMultiFileAuthState, DisconnectReason } = require('@whiskeysockets/baileys')
const pino = require('pino')
const fs = require('fs')

let db = { callsign: {}, absen: [] }
if (fs.existsSync('db.json')) db = JSON.parse(fs.readFileSync('db.json'))
function save() { fs.writeFileSync('db.json', JSON.stringify(db)) }

const RULES = `📌 GROUP RULES - ASPHALT DUALITY 88
1. Respect sesama anggota
2. Dilarang buat keributan / drama
3. Dilarang spam berlebihan
4. Jaga nama baik ASPHALTDUALITY 88
5. Jaga kekompakan & solidaritas
6. Tetap sportif, hargai komunitas lain
7. Dilarang kirim stiker / konten tidak pantas
8. Dilarang bagikan konten 18+
9. Patuhi arahan pengurus grup`

const MENU = `🏁 ASPHALT DUALITY 88 - MENU
!rules - Liat rules
!callsign list - Liat daftar callsign
!mycallsign - Cek callsign kamu
!sosmed - Sosmed kita
!tagall - Panggil semua
!absen - Absen gowes
!listabsen - Liat yang absen
!gowes - Info gowes
!random - Acak ketua gowes`

async function start() {
  const { state, saveCreds } = await useMultiFileAuthState('auth')
  const sock = makeWASocket({ auth: state, logger: pino({ level: 'silent' }) })
  sock.ev.on('creds.update', saveCreds)

  sock.ev.on('group-participants.update', async (u) => {
    if (u.action === 'add') {
      const text = `🔥 WELCOME TO DUALITY RACING 🔥\n\nHalo @${u.participants[0].split('@')[0]}!\nSelamat datang di ASPHALT DUALITY 88 🏁\n\n1. Baca dulu !rules\n2. Daftar callsign: !daftar CALLSIGN-KAMU\n3. Cek yang udah kepake: !callsign list\n\nRIDE TOGETHER, STAY SOLID`
      await sock.sendMessage(u.id, { text, mentions: u.participants })
    }
  })

  sock.ev.on('messages.upsert', async ({ messages }) => {
    const m = messages[0]
    if (!m.message || m.key.fromMe) return
    const from = m.key.remoteJid
    const isGroup = from.endsWith('@g.us')
    const sender = m.key.participant || m.key.remoteJid
    const senderNum = sender.split('@')[0]
    const body = m.message.conversation || m.message.extendedTextMessage?.text || ""
    if (!body.startsWith('!')) return
    const args = body.slice(1).trim().split(/ +/)
    const cmd = args.shift().toLowerCase()
    const isPrivate = !isGroup
    const reply = (t) => sock.sendMessage(from, { text: t }, { quoted: m })

    if (cmd === 'addlist' && isPrivate) {
      const lines = body.split('\n').slice(1)
      let count = 0
      for (let line of lines) {
        let parts = line.split('-')
        if (parts.length < 2) continue
        let name = parts[0].trim()
        let num = parts[1].trim().replace(/^0/, '62').replace(/[^0-9]/g, '') + '@s.whatsapp.net'
        db.callsign[num] = name.toUpperCase()
        count++
      }
      save()
      return reply(`✅ Berhasil! ${count} callsign tersimpan secara pribadi.`)
    }

    if (cmd === 'daftar') {
      const name = args[0]?.toUpperCase()
      if (!name) return reply('Cara: !daftar LEETA')
      if (Object.values(db.callsign).includes(name)) return reply(`❌ Callsign ${name} udah dipake!`)
      db.callsign[sender] = name
      save()
      return reply(`✅ Callsign ${name} berhasil didaftarkan buat kamu!`)
    }

    if (cmd === 'callsign') {
      const list = Object.values(db.callsign)
      if (!list.length) return reply('Belum ada callsign yang terdaftar.')
      let text = `🏴 DAFTAR CALLSIGN - ASPHALT DUALITY 88 🏴\n\n`
      list.forEach((n, i) => text += `${i + 1}. ${n}\n`)
      text += `\nTotal: ${list.length} member`
      return reply(text)
    }

    if (cmd === 'mycallsign') {
      const my = db.callsign[sender]
      return reply(my ? `Halo ${my}, callsign kamu ${my}` : 'Kamu belum daftar. Ketik: !daftar NAMA-KAMU')
    }

    if (cmd === 'rules') return reply(RULES)
    if (cmd === 'menu') return reply(MENU)
    if (cmd === 'sosmed') return reply('📱 OUR SOCIAL MEDIA\n🎵 TIKTOK: https://tiktok.com/@duality.racing')

    if (cmd === 'tagall' && isGroup) {
      const meta = await sock.groupMetadata(from)
      const mentions = meta.participants.map(p => p.id)
      let text = `📢 TAG ALL - ASPHALT DUALITY 88\n\n`
      mentions.forEach(id => {
        const cs = db.callsign[id] || id.split('@')[0]
        text += `@${id.split('@')[0]} (${cs})\n`
      })
      return sock.sendMessage(from, { text, mentions })
    }

    if (cmd === 'absen') {
      const cs = db.callsign[sender] || senderNum
      if (!db.absen.includes(cs)) db.absen.push(cs)
      save()
      return reply(`✅ ${cs} udah absen gowes! Total: ${db.absen.length}`)
    }
    if (cmd === 'listabsen') {
      return reply(`🚴 YANG IKUT GOWES:\n\n${db.absen.map((n, i) => `${i + 1}. ${n}`).join('\n') || 'Belum ada yang absen'}`)
    }
    if (cmd === 'resetabsen') { db.absen = []; save(); return reply('Absen direset ✅') }
    if (cmd === 'gowes') return reply('🚴 INFO GOWES - ASPHALT DUALITY 88\n\nAbsen dulu: !absen\nCek yang ikut: !listabsen')
    if (cmd === 'random') {
      const list = Object.values(db.callsign)
      const pick = list[Math.floor(Math.random() * list.length)]
      return reply(`🎲 KETUA GOWES MINGGU INI: ${pick}`)
    }
  })

  sock.ev.on('connection.update', (u) => {
    const { connection, lastDisconnect } = u
    if (connection === 'close') {
      const shouldReconnect = lastDisconnect?.error?.output?.statusCode !== DisconnectReason.loggedOut
      if (shouldReconnect) start()
    }
  })
}
start()
