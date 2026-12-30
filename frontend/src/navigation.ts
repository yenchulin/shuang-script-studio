// Lets sagas change pages without importing the router (which would be a circular import).
let navigate: (to: string) => void = () => {}

export function setNavigate(fn: (to: string) => void) {
  navigate = fn
}

export function navigateTo(to: string) {
  navigate(to)
}
