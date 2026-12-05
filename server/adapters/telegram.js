const API_URL = 'https://api.telegram.org'

export function telegramConfigured() {
  return true
}

function publicMediaUrl(post, filename) {
  const base = (process.env.PUBLIC_URL || 'http://localhost:8787').replace(/\/$/, '')
  if (!/^https:\/\//i.test(base)) {
    throw new Error(
      'Telegram needs a public HTTPS media URL to send files. Set PUBLIC_URL to your public domain or tunnel.',
    )
  }
  return `${base}/api/media/${post.share_token}/${encodeURIComponent(filename)}`
}

async function call(botToken, method, body) {
  const res = await fetch(`${API_URL}/bot${botToken}/${method}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })
  const data = await res.json().catch(() => ({}))
  if (!res.ok || data.ok === false) {
    throw new Error(data?.description || `Telegram API error (${res.status})`)
  }
  return data.result
}

export const telegram = {
  id: 'telegram',
  configured: telegramConfigured,
  async publish({ post, account }) {
    const botToken = account.access_token
    const chatId = account.external_id
    if (!botToken) throw new Error('Telegram bot token missing. Reconnect the account.')
    if (!chatId) throw new Error('Telegram chat id missing. Reconnect the account.')

    const text = (post.content || post.title || '').slice(0, 4096)
    const files = post.media || []
    const video = files.find((f) => /\.(mp4|mov|webm|mkv|m4v)$/i.test(f))
    const image = files.find((f) => /\.(jpe?g|png|webp|gif)$/i.test(f))

    let result
    if (video) {
      result = await call(botToken, 'sendVideo', {
        chat_id: chatId,
        video: publicMediaUrl(post, video),
        caption: text,
      })
    } else if (image) {
      result = await call(botToken, 'sendPhoto', {
        chat_id: chatId,
        photo: publicMediaUrl(post, image),
        caption: text,
      })
    } else {
      result = await call(botToken, 'sendMessage', { chat_id: chatId, text })
    }

    const messageId = result?.message_id
    return {
      remoteId: messageId ? String(messageId) : '',
      remoteUrl: messageId ? `https://t.me/c/${String(chatId).replace('-', '')}/${messageId}` : 'https://t.me',
      payload: { chatId },
    }
  },
}
