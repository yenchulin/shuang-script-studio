// The login token and reviewer name, kept in this browser.
const TOKEN_KEY = 'shuang_token'
const REVIEWER_KEY = 'shuang_reviewer'

function safeGet(key: string): string {
  try {
    return localStorage.getItem(key) || ''
  } catch {
    return ''
  }
}
function safeSet(key: string, value: string) {
  try {
    localStorage.setItem(key, value)
  } catch {
    /* storage unavailable */
  }
}

export const session = {
  get token() {
    return safeGet(TOKEN_KEY)
  },
  set token(v: string) {
    safeSet(TOKEN_KEY, v)
  },
  get reviewer() {
    return safeGet(REVIEWER_KEY)
  },
  set reviewer(v: string) {
    safeSet(REVIEWER_KEY, v)
  },
}
