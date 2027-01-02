import { Component, type ReactNode } from 'react';
import { back } from '../router';
import { tr, trx } from '../i18n';

export default class ErrorBoundary extends Component<{ children: ReactNode; resetKey: string }, { error: Error | null }> {
  state = { error: null as Error | null };
  static getDerivedStateFromError(error: Error) { return { error }; }
  componentDidUpdate(prev: { resetKey: string }) { if (prev.resetKey !== this.props.resetKey && this.state.error) this.setState({ error: null }); }
  render() {
    if (!this.state.error) return this.props.children;
    return (
      <div className="screen">
        <div className="notice bad" role="alert" style={{ marginTop: 24 }}>
          {trx('{0} Your progress is saved. Go back and try again.{1}', <b>{tr('Something went wrong on this screen.')}</b>, <div style={{ marginTop: 10 }}><button className="btn small" onClick={() => { this.setState({ error: null }); back('/home'); }}>{tr('Go back')}</button></div>)}
        </div>
      </div>
    );
  }
}
