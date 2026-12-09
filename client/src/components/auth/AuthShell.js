import Link from "next/link";
import styles from "./AuthShell.module.css";

export function AuthShell({ mode, title, subtitle, children }) {
  const isLogin = mode === "login";

  return (
    <main className={styles.page}>
      <div className={styles.ambientOne} />
      <div className={styles.ambientTwo} />
      <div className={styles.layout}>
        <section className={styles.story}>
          <Link href="/" className={styles.brand} aria-label="GlassChat home">
            <span className={styles.brandMark}><i /><i /><i /></span>
            <span>GlassChat</span>
          </Link>

          <div className={styles.storyContent}>
            <span className={styles.kicker}>A CLEARER WAY TO CONNECT</span>
            <h1>Good conversations<br /><span>start here.</span></h1>
            <p>A calmer space for the people, moments, and conversations that matter.</p>
            <div className={styles.preview}>
              <div className={styles.previewTop}>
                <span className={styles.previewAvatar}>MC</span>
                <span><strong>Maya Chen</strong><small>Online now</small></span>
                <span className={styles.liveDot} />
              </div>
              <div className={styles.bubble}>Hey! Glad we could catch up today.</div>
              <div className={styles.bubbleMine}>Me too. Let’s do it again soon.</div>
              <div className={styles.previewFoot}><span /> A little more private. A little more personal.</div>
            </div>
          </div>

          <p className={styles.storyFoot}>Thoughtful conversations, by design.</p>
        </section>

        <section className={styles.formSide}>
          <div className={styles.mobileBrand}>
            <span className={styles.brandMark}><i /><i /><i /></span>
            <span>GlassChat</span>
          </div>
          <div className={styles.formCard}>
            <div className={styles.formHeading}>
              <span className={styles.kicker}>{isLogin ? "WELCOME BACK" : "GET STARTED"}</span>
              <h2>{title}</h2>
              <p>{subtitle}</p>
            </div>
            {children}
            <div className={styles.switchLine}>
              {isLogin ? "New to GlassChat?" : "Already have an account?"}
              <Link href={isLogin ? "/signup" : "/login"}>
                {isLogin ? "Create an account" : "Log in"}
              </Link>
            </div>
          </div>
          <footer className={styles.formFoot}>
            <span>© {new Date().getFullYear()} GlassChat</span>
            <span><i /> Your conversations deserve care.</span>
          </footer>
        </section>
      </div>
    </main>
  );
}
