// The one API object the app uses: api.products.list(), api.scripts.get(id), ...
import { authApi } from './auth'
import { HttpClient } from './client'
import { configApi } from './config'
import { modelsApi } from './models'
import { productsApi } from './products'
import { scriptsApi } from './scripts'
import { settingsApi } from './settings'

class Api {
  private static instance: Api | null = null

  static getInstance(): Api {
    return (Api.instance ??= new Api())
  }

  private readonly http = new HttpClient()

  readonly auth = authApi(this.http)
  readonly config = configApi(this.http)
  readonly products = productsApi(this.http)
  readonly scripts = scriptsApi(this.http)
  readonly models = modelsApi(this.http)
  readonly settings = settingsApi(this.http)

  private constructor() {}

  /** Called whenever the server answers 401. */
  setUnauthorizedHandler(fn: () => void) {
    this.http.setUnauthorizedHandler(fn)
  }
}

export const api = Api.getInstance()
