import { useEffect, useReducer, useRef, type Dispatch } from 'react'
import { initialState, reducer, type ProjectAction, type ProjectState } from '../app/state'

export function useProject(): [ProjectState, Dispatch<ProjectAction>] {
  const [state, dispatch] = useReducer(reducer, initialState)
  const previous = useRef(state.visual)

  useEffect(() => {
    const old = previous.current
    if (old && old !== state.visual) old.source.dispose()
    previous.current = state.visual
  }, [state.visual])

  useEffect(() => () => previous.current?.source.dispose(), [])

  return [state, dispatch]
}
