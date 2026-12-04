import { createContext, useContext, useState, type ReactNode } from 'react'

interface UnsavedChangesContextValue {
  hasUnsavedChanges: boolean
  setHasUnsavedChanges: (dirty: boolean) => void
  confirmNavigationIfDirty: (promptText: string) => boolean
}

const UnsavedChangesContext = createContext<UnsavedChangesContextValue>({
  hasUnsavedChanges: false,
  setHasUnsavedChanges: () => {},
  confirmNavigationIfDirty: () => true,
})

export function UnsavedChangesProvider({ children }: { children: ReactNode }) {
  const [hasUnsavedChanges, setHasUnsavedChanges] = useState(false)

  const confirmNavigationIfDirty = (promptText: string) => {
    if (!hasUnsavedChanges) return true
    return window.confirm(promptText)
  }

  return (
    <UnsavedChangesContext.Provider
      value={{ hasUnsavedChanges, setHasUnsavedChanges, confirmNavigationIfDirty }}
    >
      {children}
    </UnsavedChangesContext.Provider>
  )
}

export function useUnsavedChanges() {
  return useContext(UnsavedChangesContext)
}
