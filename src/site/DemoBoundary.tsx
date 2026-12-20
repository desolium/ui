import { Component, type ReactNode } from 'react'
import { pressFeedback } from '../kit/press'

// One failing example should not take the other previews with it.
export class DemoBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false }
  static getDerivedStateFromError() {
    return { failed: true }
  }
  render() {
    if (!this.state.failed) return this.props.children
    return (
      <div className="demo-error" role="alert">
        This preview stopped working.
        <button {...pressFeedback} onClick={() => this.setState({ failed: false })}>
          Try again
        </button>
      </div>
    )
  }
}
