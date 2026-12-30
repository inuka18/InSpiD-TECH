import { Component } from "react";

export class AppErrorBoundary extends Component {
  state = { error: null };

  static getDerivedStateFromError(error) {
    return { error };
  }

  componentDidCatch(error, info) {
    console.error("Application render failed:", error, info.componentStack);
  }

  render() {
    if (!this.state.error) return this.props.children;
    return (
      <main className="flex min-h-screen items-center justify-center bg-background p-6 text-foreground">
        <section className="w-full max-w-xl rounded-xl border border-border bg-card p-6 shadow-sm">
          <h1 className="text-lg font-semibold">This screen ran into a problem</h1>
          <p className="mt-2 text-sm text-muted-foreground">Reload the page to try again. If it happens again, share this message:</p>
          <pre className="mt-4 max-h-48 overflow-auto whitespace-pre-wrap rounded-md bg-muted p-3 text-xs">{this.state.error?.message || "Unknown render error"}</pre>
          <button type="button" onClick={() => window.location.reload()} className="mt-4 rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground">Reload page</button>
        </section>
      </main>
    );
  }
}
