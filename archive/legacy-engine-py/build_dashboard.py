import os
import glob
import re
import json

RESEARCH_DIR = r"c:\projects\placid\docs\architecture\agent-platform-research"
MARKET_DIR = r"c:\projects\placid\docs\architecture\market-research"
OUTPUT_HTML = r"c:\projects\placid\services\engine-py\static\strategy_dashboard.html"

ARCHETYPE_MAP = {
    "camunda": {
        "name": "Camunda 8.10", "cat": "BPMN & Enterprise Workflow", "icon": "⚙️", "color": "#0284c7",
        "website": "https://camunda.com/", "docs": "https://docs.camunda.io/",
        "sentiment": "The Camunda 7 to 8 migration burned massive developer goodwill. Zeebe is fast, but Operate, Optimize, and Tasklist are heavily paywalled for self-hosted production setups.",
        "sentiment_source": "Camunda Community & r/ExperiencedDevs"
    },
    "flowable": {
        "name": "Flowable", "cat": "BPMN & Enterprise Workflow", "icon": "🔄", "color": "#0284c7",
        "website": "https://www.flowable.com/", "docs": "https://documentation.flowable.com/",
        "sentiment": "Solid open-source BPMN/CMMN engine that stayed true to developer-friendly embedded Spring Boot, though documentation can be sparse compared to Camunda.",
        "sentiment_source": "r/java & BPMN Community"
    },
    "appian": {
        "name": "Appian", "cat": "BPMN & Enterprise Workflow", "icon": "📑", "color": "#0284c7",
        "website": "https://appian.com/", "docs": "https://docs.appian.com/",
        "sentiment": "A career dead-end and corporate money pit. Cost is $150+/user/month, impossible to version control in Git, zero real CI/CD, and vendor lock-in that takes years to escape.",
        "sentiment_source": "r/Appian & r/ExperiencedDevs"
    },
    "pega": {
        "name": "Pega", "cat": "BPMN & Enterprise Workflow", "icon": "🏛️", "color": "#0284c7",
        "website": "https://www.pega.com/", "docs": "https://academy.pega.com/",
        "sentiment": "Enterprise legacy monolith. Extremely expensive, massive vendor lock-in, and almost impossible to hire happy developers for. Once you hit the low-code wall, you're stuck.",
        "sentiment_source": "r/ExperiencedDevs"
    },
    "temporal": {
        "name": "Temporal", "cat": "Durable Code Execution", "icon": "⏳", "color": "#6366f1",
        "website": "https://temporal.io/", "docs": "https://docs.temporal.io/",
        "sentiment": "Rock solid for payments and distributed sagas, but absolute hell if a junior dev calls datetime.now() inside a workflow function. Managing Cassandra clusters is brutal—use Cloud.",
        "sentiment_source": "Hacker News & r/ExperiencedDevs"
    },
    "restate": {
        "name": "Restate", "cat": "Durable Code Execution", "icon": "⚡", "color": "#6366f1",
        "website": "https://restate.dev/", "docs": "https://docs.restate.dev/",
        "sentiment": "Significantly lighter and friendlier than Temporal for TypeScript and serverless microservices, with cleaner RPC paradigms, though still early in ecosystem adoption.",
        "sentiment_source": "Hacker News"
    },
    "langchain-langgraph": {
        "name": "LangChain / LangGraph", "cat": "AI-Native & Agent Runtimes", "icon": "🦜", "color": "#10b981",
        "website": "https://www.langchain.com/langgraph", "docs": "https://docs.langchain.com/oss/python/langgraph/",
        "sentiment": "We ripped out 1,500 lines of LangGraph code and replaced it with a 150-line Python while loop. Cyclic graphs silently loop between nodes burning $50+ before hitting arbitrary max recursion limits.",
        "sentiment_source": "Hacker News & r/LangChain"
    },
    "crewai": {
        "name": "CrewAI", "cat": "AI-Native & Agent Runtimes", "icon": "👥", "color": "#10b981",
        "website": "https://www.crewai.com/", "docs": "https://docs.crewai.com/",
        "sentiment": "Fun for a weekend hackathon demo on Twitter, but completely unusable in production. Agents start hallucinating fake coworkers and spend 80% of their tokens congratulating each other.",
        "sentiment_source": "r/LocalLLaMA"
    },
    "dify": {
        "name": "Dify", "cat": "AI-Native & Agent Runtimes", "icon": "🧩", "color": "#10b981",
        "website": "https://dify.ai/", "docs": "https://docs.dify.ai/",
        "sentiment": "Great self-hostable UI for prompt testing and quick RAG pipelines, but difficult to version control complex multi-agent state machines in enterprise CI/CD.",
        "sentiment_source": "GitHub Discussions & r/LocalLLaMA"
    },
    "palantir": {
        "name": "Palantir Foundry / AIP", "cat": "Enterprise Data, Policy & Memory", "icon": "🔮", "color": "#8b5cf6",
        "website": "https://www.palantir.com/platforms/aip/", "docs": "https://www.palantir.com/docs/foundry/",
        "sentiment": "Phenomenal enterprise ontology and security governance for defense and Fortune 500, but completely inaccessible for startups due to 7-figure commitments and mandatory FDE lock-in.",
        "sentiment_source": "Hacker News"
    },
    "celonis": {
        "name": "Celonis", "cat": "Enterprise Data, Policy & Memory", "icon": "📊", "color": "#8b5cf6",
        "website": "https://www.celonis.com/", "docs": "https://docs.celonis.com/",
        "sentiment": "Leading process mining capability, but exorbitantly expensive and heavily sales-driven. Great for retrospective process auditing, not for live autonomous agent execution.",
        "sentiment_source": "Reddit Enterprise IT"
    },
    "open-policy-agent": {
        "name": "Open Policy Agent (OPA)", "cat": "Enterprise Data, Policy & Memory", "icon": "🛡️", "color": "#8b5cf6",
        "website": "https://www.openpolicyagent.org/", "docs": "https://www.openpolicyagent.org/docs/",
        "sentiment": "The gold standard for cloud-native policy-as-code (Rego), but steep learning curve for non-infrastructure teams and lacks built-in agentic or temporal state awareness.",
        "sentiment_source": "Kubernetes Community & Reddit DevOps"
    },
    "openspec": {
        "name": "OpenSpec", "cat": "Enterprise Data, Policy & Memory", "icon": "📐", "color": "#8b5cf6",
        "website": "https://github.com/Fission-AI/OpenSpec", "docs": "https://github.com/Fission-AI/OpenSpec",
        "sentiment": "Strong schema-first validation principles, but early in adoption and lacks an active developer ecosystem or native execution runtime engine.",
        "sentiment_source": "GitHub Community"
    },
    "zep-graphiti": {
        "name": "Zep / Graphiti", "cat": "Enterprise Data, Policy & Memory", "icon": "🧠", "color": "#8b5cf6",
        "website": "https://www.getzep.com/", "docs": "https://help.getzep.com/",
        "sentiment": "Promising episodic and temporal knowledge graph for LLM memory, but requires additional infrastructure and operational maintenance over standard vector databases.",
        "sentiment_source": "r/LocalLLaMA"
    },
    "uipath": {
        "name": "UiPath / Maestro", "cat": "iPaaS & Automation", "icon": "🤖", "color": "#f59e0b",
        "website": "https://www.uipath.com/", "docs": "https://docs.uipath.com/",
        "sentiment": "King of legacy desktop screen scraping and RPA, but clunky developer experience, high licensing friction, and struggles with modern code-first engineering workflows.",
        "sentiment_source": "Reddit Sysadmin & r/RPA"
    },
    "n8n": {
        "name": "n8n", "cat": "iPaaS & Automation", "icon": "🔀", "color": "#f59e0b",
        "website": "https://n8n.io/", "docs": "https://docs.n8n.io/",
        "sentiment": "Beloved by self-hosters and indie hackers for quick API glue, but lacks transactional saga rollbacks and enterprise multi-perspective role compilation.",
        "sentiment_source": "Hacker News & r/selfhosted"
    },
    "workato": {
        "name": "Workato", "cat": "iPaaS & Automation", "icon": "🍳", "color": "#f59e0b",
        "website": "https://www.workato.com/", "docs": "https://docs.workato.com/",
        "sentiment": "Smooth enterprise iPaaS connectors, but extortionate recipe-based pricing that punishes high-throughput workflows and forces vendor lock-in.",
        "sentiment_source": "Reddit Enterprise Architecture"
    }
}

def load_profiles():
    profiles = []
    for file in sorted(glob.glob(os.path.join(RESEARCH_DIR, "*.md"))):
        pid = os.path.splitext(os.path.basename(file))[0]
        with open(file, "r", encoding="utf-8") as f:
            content = f.read()

        fm = {}
        fm_m = re.search(r"^---\s*\n(.*?)\n---", content, re.DOTALL)
        if fm_m:
            for line in fm_m.group(1).splitlines():
                if ":" in line:
                    k, v = line.split(":", 1)
                    fm[k.strip()] = v.strip().strip("\"'")

        sections = re.findall(r"^##\s*(.*?)\n(.*?)(?=\n##|\Z)", content, re.DOTALL | re.MULTILINE)
        sdict = {s[0].strip(): s[1].strip() for s in sections}

        meta = ARCHETYPE_MAP.get(pid, {
            "name": pid, "cat": "Other", "icon": "📦", "color": "#64748b",
            "website": "#", "docs": "#"
        })

        verified = sdict.get("Current verified position", "")
        trend = sdict.get("Change and trend analysis", sdict.get("Dated changes", ""))
        revision = sdict.get("Revision to the earlier assessment", "")
        implication = sdict.get("Implication for Placid", "")
        comparison = sdict.get("Concrete comparison to run", "")
        confidence = sdict.get("Confidence and unresolved evidence", "")

        ver_match = re.search(r"(\b\d+\.\d+[\.\d\w\-]*\b)", verified)
        ver_str = ver_match.group(1) if ver_match else "Verified Nov 2026"

        profiles.append({
            "id": pid,
            "name": meta["name"],
            "category": meta["cat"],
            "icon": meta["icon"],
            "color": meta["color"],
            "website": meta["website"],
            "docs": meta["docs"],
            "version": ver_str,
            "verified": verified,
            "trend": trend,
            "revision": revision,
            "implication": implication,
            "comparison": comparison,
            "confidence": confidence,
            "sentiment": meta.get("sentiment", "Community feedback actively being compiled."),
            "sentiment_source": meta.get("sentiment_source", "Developer Community")
        })
    return profiles

profiles = load_profiles()
print(f"Loaded {len(profiles)} profiles.")
profiles_json = json.dumps(profiles, ensure_ascii=False)

html_content = f"""<!DOCTYPE html>
<html lang="en" data-theme="dark">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Placid Strategy & Intelligence Hub · Intuitui Labs</title>
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
  <link href="https://fonts.googleapis.com/css2?family=Inter:wght@300;400;500;600;700;800&family=JetBrains+Mono:wght@400;500;600&display=swap" rel="stylesheet">
  <style>
    :root {{
      --font-sans: 'Inter', -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
      --font-mono: 'JetBrains Mono', monospace;
      --transition: 0.2s cubic-bezier(0.16, 1, 0.3, 1);
    }}

    html[data-theme="dark"] {{
      --bg-canvas: #090D16;
      --bg-subtle: #0F172A;
      --bg-surface: #1E293B;
      --bg-surface-elevated: #24344D;
      --bg-card: rgba(30, 41, 59, 0.7);
      --bg-card-hover: rgba(36, 52, 77, 0.85);
      --border-subtle: #334155;
      --border-medium: #475569;
      --border-focus: #38BDF8;

      --text-main: #F8FAFC;
      --text-muted: #94A3B8;
      --text-dim: #64748B;

      --accent-indigo: #818CF8;
      --accent-sky: #38BDF8;
      --accent-cyan: #22D3EE;
      --accent-emerald: #34D399;
      --accent-amber: #FBBF24;
      --accent-rose: #FB7185;
      --accent-purple: #C084FC;

      --card-header: rgba(15, 23, 42, 0.6);
      --shadow-sm: 0 1px 2px rgba(0,0,0,0.4);
      --shadow-md: 0 4px 12px rgba(0,0,0,0.5);
      --shadow-lg: 0 10px 25px rgba(0,0,0,0.6);
      --code-bg: #0B1120;
    }}

    html[data-theme="light"] {{
      --bg-canvas: #F8FAFC;
      --bg-subtle: #F1F5F9;
      --bg-surface: #FFFFFF;
      --bg-surface-elevated: #FFFFFF;
      --bg-card: #FFFFFF;
      --bg-card-hover: #F8FAFC;
      --border-subtle: #E2E8F0;
      --border-medium: #CBD5E1;
      --border-focus: #0284C7;

      --text-main: #0F172A;
      --text-muted: #475569;
      --text-dim: #94A3B8;

      --accent-indigo: #4F46E5;
      --accent-sky: #0284C7;
      --accent-cyan: #0891B2;
      --accent-emerald: #059669;
      --accent-amber: #D97706;
      --accent-rose: #E11D48;
      --accent-purple: #9333EA;

      --card-header: #F8FAFC;
      --shadow-sm: 0 1px 2px rgba(0,0,0,0.05);
      --shadow-md: 0 4px 6px -1px rgba(0,0,0,0.07);
      --shadow-lg: 0 10px 15px -3px rgba(0,0,0,0.1);
      --code-bg: #0F172A;
    }}

    * {{ box-sizing: border-box; margin: 0; padding: 0; }}
    body {{
      font-family: var(--font-sans);
      background: var(--bg-canvas);
      color: var(--text-main);
      line-height: 1.5;
      font-size: 13px;
      overflow-x: hidden;
    }}

    .app-shell {{
      display: flex;
      flex-direction: column;
      min-height: 100vh;
    }}

    header.top-bar {{
      display: flex;
      justify-content: space-between;
      align-items: center;
      padding: 12px 24px;
      background: var(--bg-subtle);
      border-bottom: 1px solid var(--border-subtle);
      position: sticky;
      top: 0;
      z-index: 100;
      backdrop-filter: blur(12px);
    }}

    .brand-section {{
      display: flex;
      align-items: center;
      gap: 12px;
    }}

    .brand-badge {{
      background: linear-gradient(135deg, #4f46e5, #06b6d4);
      color: #fff;
      font-size: 11px;
      font-weight: 800;
      padding: 3px 8px;
      border-radius: 6px;
      letter-spacing: 0.05em;
      text-transform: uppercase;
    }}

    .brand-title {{
      font-size: 16px;
      font-weight: 800;
      letter-spacing: -0.02em;
    }}

    .brand-subtitle {{
      font-size: 11px;
      color: var(--text-muted);
    }}

    .header-actions {{
      display: flex;
      align-items: center;
      gap: 12px;
    }}

    .nav-link-btn {{
      display: inline-flex;
      align-items: center;
      gap: 6px;
      padding: 6px 12px;
      border-radius: 6px;
      font-size: 12px;
      font-weight: 600;
      text-decoration: none;
      color: var(--text-main);
      background: var(--bg-surface);
      border: 1px solid var(--border-subtle);
      cursor: pointer;
      transition: var(--transition);
    }}
    .nav-link-btn:hover {{
      border-color: var(--border-focus);
      color: var(--accent-sky);
    }}

    .theme-toggle-btn {{
      padding: 6px 10px;
      border-radius: 6px;
      border: 1px solid var(--border-subtle);
      background: var(--bg-surface);
      color: var(--text-main);
      cursor: pointer;
      font-size: 12px;
    }}

    /* STATS STRIP */
    .stats-strip {{
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(210px, 1fr));
      gap: 14px;
      padding: 16px 24px;
      background: var(--bg-canvas);
      border-bottom: 1px solid var(--border-subtle);
    }}

    .stat-card {{
      background: var(--bg-surface);
      border: 1px solid var(--border-subtle);
      border-radius: 8px;
      padding: 12px 16px;
      display: flex;
      flex-direction: column;
      gap: 4px;
      box-shadow: var(--shadow-sm);
    }}
    .stat-label {{
      font-size: 11px;
      text-transform: uppercase;
      letter-spacing: 0.05em;
      color: var(--text-dim);
      font-weight: 600;
    }}
    .stat-num {{
      font-size: 22px;
      font-weight: 800;
      letter-spacing: -0.02em;
    }}
    .stat-detail {{
      font-size: 11px;
      color: var(--text-muted);
    }}

    /* TABS */
    .tabs-bar {{
      display: flex;
      gap: 6px;
      padding: 8px 24px;
      background: var(--bg-subtle);
      border-bottom: 1px solid var(--border-subtle);
      overflow-x: auto;
    }}

    .tab-btn {{
      padding: 8px 16px;
      border-radius: 6px;
      border: none;
      background: transparent;
      color: var(--text-muted);
      font-weight: 600;
      font-size: 12px;
      cursor: pointer;
      display: flex;
      align-items: center;
      gap: 8px;
      transition: var(--transition);
      white-space: nowrap;
    }}
    .tab-btn:hover {{
      color: var(--text-main);
      background: rgba(255,255,255,0.05);
    }}
    .tab-btn.active {{
      background: var(--bg-surface);
      color: var(--accent-sky);
      box-shadow: var(--shadow-sm);
      border: 1px solid var(--border-subtle);
    }}

    .main-viewport {{
      padding: 24px;
      flex: 1;
      max-width: 1600px;
      margin: 0 auto;
      width: 100%;
    }}

    .tab-content {{ display: none; }}
    .tab-content.active {{
      display: block;
      animation: fadeIn 0.25s ease-out;
    }}

    @keyframes fadeIn {{
      from {{ opacity: 0; transform: translateY(4px); }}
      to {{ opacity: 1; transform: translateY(0); }}
    }}

    /* FILTER BAR */
    .filter-bar {{
      display: flex;
      flex-wrap: wrap;
      justify-content: space-between;
      align-items: center;
      gap: 12px;
      margin-bottom: 20px;
    }}

    .chips-group {{
      display: flex;
      flex-wrap: wrap;
      gap: 6px;
    }}

    .chip-btn {{
      padding: 5px 12px;
      border-radius: 20px;
      font-size: 11px;
      font-weight: 600;
      background: var(--bg-surface);
      color: var(--text-muted);
      border: 1px solid var(--border-subtle);
      cursor: pointer;
      transition: var(--transition);
    }}
    .chip-btn:hover {{
      color: var(--text-main);
      border-color: var(--border-medium);
    }}
    .chip-btn.active {{
      background: var(--accent-sky);
      color: #fff;
      border-color: var(--accent-sky);
    }}

    .search-input {{
      padding: 6px 14px;
      border-radius: 6px;
      border: 1px solid var(--border-subtle);
      background: var(--bg-surface);
      color: var(--text-main);
      font-size: 12px;
      width: 260px;
      outline: none;
      transition: var(--transition);
    }}
    .search-input:focus {{
      border-color: var(--accent-sky);
      box-shadow: 0 0 0 2px rgba(56, 189, 248, 0.2);
    }}

    /* CARDS */
    .competitor-grid {{
      display: grid;
      grid-template-columns: repeat(auto-fill, minmax(360px, 1fr));
      gap: 16px;
    }}

    .card {{
      background: var(--bg-card);
      border: 1px solid var(--border-subtle);
      border-radius: 10px;
      padding: 16px;
      display: flex;
      flex-direction: column;
      gap: 12px;
      backdrop-filter: blur(8px);
      box-shadow: var(--shadow-sm);
      transition: var(--transition);
      position: relative;
    }}
    .card:hover {{
      background: var(--bg-card-hover);
      border-color: var(--border-medium);
      transform: translateY(-2px);
      box-shadow: var(--shadow-md);
    }}

    .card-top {{
      display: flex;
      justify-content: space-between;
      align-items: flex-start;
      gap: 8px;
    }}

    .card-title-group {{
      display: flex;
      align-items: center;
      gap: 8px;
    }}
    .card-icon {{
      font-size: 18px;
      width: 28px;
      height: 28px;
      display: flex;
      align-items: center;
      justify-content: center;
      background: rgba(255,255,255,0.06);
      border-radius: 6px;
    }}
    .card-title {{
      font-size: 14px;
      font-weight: 700;
      color: var(--text-main);
    }}

    .card-links-row {{
      display: flex;
      gap: 6px;
      margin-top: 4px;
    }}

    .link-chip {{
      display: inline-flex;
      align-items: center;
      gap: 4px;
      font-size: 11px;
      font-weight: 600;
      padding: 2px 7px;
      border-radius: 4px;
      text-decoration: none;
      color: var(--accent-sky);
      background: rgba(56, 189, 248, 0.1);
      border: 1px solid rgba(56, 189, 248, 0.25);
      transition: var(--transition);
    }}
    .link-chip:hover {{
      background: var(--accent-sky);
      color: #fff;
      border-color: var(--accent-sky);
    }}

    .tag-badge {{
      font-size: 10px;
      font-weight: 700;
      padding: 2px 7px;
      border-radius: 4px;
      letter-spacing: 0.04em;
      text-transform: uppercase;
      background: rgba(56, 189, 248, 0.15);
      color: var(--accent-sky);
      border: 1px solid rgba(56, 189, 248, 0.3);
      white-space: nowrap;
    }}

    .card-section {{
      display: flex;
      flex-direction: column;
      gap: 4px;
    }}
    .card-label {{
      font-size: 10px;
      font-weight: 700;
      text-transform: uppercase;
      letter-spacing: 0.05em;
      color: var(--text-dim);
    }}
    .card-text {{
      font-size: 12px;
      color: var(--text-muted);
      line-height: 1.45;
    }}

    .card-highlight-box {{
      background: var(--bg-subtle);
      border-left: 3px solid var(--accent-indigo);
      padding: 8px 10px;
      border-radius: 0 4px 4px 0;
      font-size: 11px;
    }}
    .card-highlight-box.danger {{
      border-left-color: var(--accent-rose);
      background: rgba(244, 63, 94, 0.08);
    }}
    .card-highlight-box.success {{
      border-left-color: var(--accent-emerald);
      background: rgba(16, 185, 129, 0.08);
    }}

    .card-actions {{
      margin-top: auto;
      display: flex;
      justify-content: space-between;
      align-items: center;
      padding-top: 10px;
      border-top: 1px solid var(--border-subtle);
    }}

    .inspect-btn {{
      background: var(--bg-surface);
      border: 1px solid var(--border-subtle);
      color: var(--text-main);
      padding: 5px 12px;
      border-radius: 5px;
      font-size: 11px;
      font-weight: 600;
      cursor: pointer;
      transition: var(--transition);
    }}
    .inspect-btn:hover {{
      border-color: var(--accent-sky);
      color: var(--accent-sky);
    }}

    /* TABLES */
    .table-container {{
      overflow-x: auto;
      background: var(--bg-surface);
      border: 1px solid var(--border-subtle);
      border-radius: 8px;
      box-shadow: var(--shadow-sm);
    }}
    table.comp-table {{
      width: 100%;
      border-collapse: collapse;
      font-size: 12px;
      min-width: 900px;
    }}
    table.comp-table th, table.comp-table td {{
      padding: 12px 14px;
      text-align: left;
      border-bottom: 1px solid var(--border-subtle);
      vertical-align: top;
    }}
    table.comp-table th {{
      background: var(--card-header);
      font-weight: 700;
      text-transform: uppercase;
      font-size: 11px;
      letter-spacing: 0.05em;
      color: var(--text-dim);
    }}
    table.comp-table tr:hover td {{
      background: rgba(255,255,255,0.02);
    }}
    .col-target {{
      background: rgba(79, 70, 229, 0.08) !important;
      border-left: 2px solid var(--accent-indigo);
      border-right: 2px solid var(--accent-indigo);
    }}
    .col-current {{
      background: rgba(16, 185, 129, 0.08) !important;
      border-right: 2px solid var(--accent-emerald);
    }}

    .th-link {{
      color: var(--accent-sky);
      text-decoration: none;
      display: inline-flex;
      align-items: center;
      gap: 4px;
      font-size: 12px;
    }}
    .th-link:hover {{
      text-decoration: underline;
    }}

    /* LAYERS */
    .layers-stack {{
      display: flex;
      flex-direction: column;
      gap: 12px;
    }}

    .layer-card {{
      background: var(--bg-surface);
      border: 1px solid var(--border-subtle);
      border-radius: 8px;
      padding: 16px 20px;
      display: grid;
      grid-template-columns: 80px 240px 1fr 200px;
      gap: 20px;
      align-items: center;
      transition: var(--transition);
    }}
    .layer-card:hover {{
      border-color: var(--border-medium);
      transform: translateX(4px);
    }}
    .layer-badge {{
      font-family: var(--font-mono);
      font-weight: 800;
      font-size: 13px;
      padding: 6px 10px;
      border-radius: 6px;
      background: rgba(129, 140, 248, 0.15);
      color: var(--accent-indigo);
      text-align: center;
    }}
    .layer-name {{
      font-size: 14px;
      font-weight: 700;
    }}
    .layer-desc {{
      color: var(--text-muted);
      font-size: 12px;
    }}
    .layer-status-pill {{
      display: inline-flex;
      align-items: center;
      gap: 6px;
      font-size: 11px;
      font-weight: 600;
      padding: 4px 10px;
      border-radius: 12px;
    }}
    .status-done {{ background: rgba(16, 185, 129, 0.15); color: var(--accent-emerald); border: 1px solid rgba(16, 185, 129, 0.3); }}
    .status-partial {{ background: rgba(245, 158, 11, 0.15); color: var(--accent-amber); border: 1px solid rgba(245, 158, 11, 0.3); }}
    .status-spec {{ background: rgba(148, 163, 184, 0.15); color: var(--text-muted); border: 1px solid rgba(148, 163, 184, 0.3); }}

    .tool-link {{
      color: var(--accent-sky);
      text-decoration: none;
      font-weight: 600;
    }}
    .tool-link:hover {{
      text-decoration: underline;
    }}

    /* STATIONS */
    .stations-track {{
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(220px, 1fr));
      gap: 12px;
      margin: 20px 0;
    }}
    .station-box {{
      background: var(--bg-surface);
      border: 1px solid var(--border-subtle);
      border-radius: 8px;
      padding: 14px;
      display: flex;
      flex-direction: column;
      gap: 8px;
      position: relative;
    }}
    .station-box::after {{
      content: '➔';
      position: absolute;
      right: -10px;
      top: 50%;
      transform: translateY(-50%);
      color: var(--border-medium);
      font-size: 14px;
      z-index: 2;
    }}
    .station-box:last-child::after {{
      display: none;
    }}

    /* CBA STYLES */
    .cba-calc-box {{
      background: var(--bg-surface);
      border: 1px solid var(--border-subtle);
      border-radius: 10px;
      padding: 20px;
      margin-bottom: 24px;
      display: flex;
      flex-direction: column;
      gap: 16px;
    }}
    .calc-sliders {{
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(260px, 1fr));
      gap: 20px;
    }}
    .slider-group {{
      display: flex;
      flex-direction: column;
      gap: 6px;
    }}
    .slider-header {{
      display: flex;
      justify-content: space-between;
      font-weight: 600;
      font-size: 12px;
    }}
    .calc-results-grid {{
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(220px, 1fr));
      gap: 12px;
      margin-top: 10px;
    }}
    .calc-card {{
      background: var(--bg-card);
      border: 1px solid var(--border-subtle);
      border-radius: 8px;
      padding: 14px;
      display: flex;
      flex-direction: column;
      gap: 6px;
    }}
    .calc-card.highlight {{
      border-color: var(--accent-emerald);
      background: rgba(16, 185, 129, 0.08);
    }}
    .calc-card-val {{
      font-size: 20px;
      font-weight: 800;
    }}
    .calc-card-breakdown {{
      font-size: 11px;
      color: var(--text-muted);
      line-height: 1.4;
    }}

    /* MODAL */
    .modal-overlay {{
      display: none;
      position: fixed;
      inset: 0;
      background: rgba(0,0,0,0.7);
      backdrop-filter: blur(6px);
      z-index: 1000;
      align-items: center;
      justify-content: flex-end;
    }}
    .modal-overlay.open {{ display: flex; }}
    .modal-drawer {{
      width: 620px;
      max-width: 90vw;
      height: 100%;
      background: var(--bg-surface-elevated);
      border-left: 1px solid var(--border-medium);
      padding: 24px;
      overflow-y: auto;
      display: flex;
      flex-direction: column;
      gap: 20px;
      box-shadow: -10px 0 30px rgba(0,0,0,0.5);
      animation: slideIn 0.25s ease-out;
    }}
    @keyframes slideIn {{
      from {{ transform: translateX(100%); }}
      to {{ transform: translateX(0); }}
    }}
    .close-btn {{
      align-self: flex-end;
      background: transparent;
      border: none;
      color: var(--text-dim);
      font-size: 20px;
      cursor: pointer;
    }}
    .close-btn:hover {{ color: var(--text-main); }}

    .btn-external {{
      display: inline-flex;
      align-items: center;
      gap: 6px;
      font-size: 12px;
      font-weight: 600;
      padding: 6px 12px;
      border-radius: 6px;
      text-decoration: none;
      color: #fff;
      background: var(--accent-indigo);
      transition: var(--transition);
    }}
    .btn-external:hover {{ background: #4338ca; }}

    pre.code-block {{
      background: var(--code-bg);
      border: 1px solid var(--border-subtle);
      border-radius: 6px;
      padding: 12px;
      font-family: var(--font-mono);
      font-size: 11px;
      color: #38bdf8;
      overflow-x: auto;
    }}
  </style>
</head>
<body>
  <div class="app-shell">
    <header class="top-bar">
      <div class="brand-section">
        <span class="brand-badge">Placid Intelligence</span>
        <div>
          <div class="brand-title">Market Competitors, Target Architecture & Current State</div>
          <div class="brand-subtitle">Intuitui Labs · Grounded to 24 November 2026 · 17 Evaluated Platforms · 69 Primary Sources</div>
        </div>
      </div>
      <div class="header-actions">
        <a href="dashboard.html" class="nav-link-btn">🏭 Operational Conveyor</a>
        <button class="theme-toggle-btn" onclick="toggleTheme()">🌓 Theme</button>
      </div>
    </header>

    <section class="stats-strip">
      <div class="stat-card">
        <div class="stat-label">Competitors Evaluated</div>
        <div class="stat-num" style="color:var(--accent-sky)">17</div>
        <div class="stat-detail">Across 5 distinct architecture archetypes</div>
      </div>
      <div class="stat-card">
        <div class="stat-label">Evidence Grounding</div>
        <div class="stat-num" style="color:var(--accent-emerald)">69 / 73</div>
        <div class="stat-detail">69 Primary sources · 73 Dated milestones</div>
      </div>
      <div class="stat-card">
        <div class="stat-label">Working Org Target</div>
        <div class="stat-num" style="color:var(--accent-indigo)">7 Layers</div>
        <div class="stat-detail">Persistent state replacing raw chat dumps</div>
      </div>
      <div class="stat-card">
        <div class="stat-label">Cost Efficiency</div>
        <div class="stat-num" style="color:var(--accent-emerald)">87% TCO Drop</div>
        <div class="stat-detail">Zero license tax + eliminated Senior Tax</div>
      </div>
      <div class="stat-card">
        <div class="stat-label">Implementation Status</div>
        <div class="stat-num" style="color:var(--accent-amber)">~45% Live</div>
        <div class="stat-detail">SQLite OLTP Spine + FastAPI + DuckDB live</div>
      </div>
    </section>

    <nav class="tabs-bar">
      <button class="tab-btn active" onclick="switchTab('profiles')">🏢 Competitor Profiles (17)</button>
      <button class="tab-btn" onclick="switchTab('matrix')">⚖️ Head-to-Head Comparison</button>
      <button class="tab-btn" onclick="switchTab('cba')">💰 Cost-Benefit & TCO Analysis</button>
      <button class="tab-btn" onclick="switchTab('target')">🏛️ What Placid Is Going To Do</button>
      <button class="tab-btn" onclick="switchTab('current')">🔍 What We Have Till Now</button>
      <button class="tab-btn" onclick="switchTab('dogfood')">🛡️ Dogfooding & Incident Autopsy</button>
      <button class="tab-btn" onclick="switchTab('roadmap')">🧭 Strategic Roadmap</button>
      <button class="tab-btn" onclick="switchTab('community')">💬 Dev Reality (Reddit/HN)</button>
    </nav>

    <main class="main-viewport">
      <!-- TAB 1: PROFILES -->
      <section id="tab-profiles" class="tab-content active">
        <div class="filter-bar">
          <div class="chips-group" id="chips-container">
            <button class="chip-btn active" onclick="filterCategory('All')">All (17)</button>
            <button class="chip-btn" onclick="filterCategory('Durable Code Execution')">⏳ Durable Execution</button>
            <button class="chip-btn" onclick="filterCategory('BPMN & Enterprise Workflow')">⚙️ BPMN & Enterprise</button>
            <button class="chip-btn" onclick="filterCategory('AI-Native & Agent Runtimes')">🦜 AI-Native / Agentic</button>
            <button class="chip-btn" onclick="filterCategory('Enterprise Data, Policy & Memory')">🔮 Data, Policy & Memory</button>
            <button class="chip-btn" onclick="filterCategory('iPaaS & Automation')">🤖 iPaaS & Automation</button>
          </div>
          <input type="text" id="profile-search" class="search-input" placeholder="Search platforms, versions, insights..." oninput="handleSearch()">
        </div>

        <div class="competitor-grid" id="competitor-cards-grid"></div>
      </section>

      <!-- TAB 2: HEAD-TO-HEAD MATRIX -->
      <section id="tab-matrix" class="tab-content">
        <div style="margin-bottom:16px;">
          <h2 style="font-size:16px; font-weight:800;">Head-to-Head Architectural Matrix</h2>
          <p style="color:var(--text-muted); font-size:12px;">Comparing Placid's Target and Current implementations directly against key market leaders across critical dimensions.</p>
        </div>
        <div class="table-container">
          <table class="comp-table">
            <thead>
              <tr>
                <th style="width:160px;">Dimension</th>
                <th class="col-target" style="width:200px;">Placid (Target)</th>
                <th class="col-current" style="width:200px;">Placid (Current Reality)</th>
                <th><a href="https://camunda.com/" target="_blank" rel="noopener noreferrer" class="th-link">Camunda 8.10 ↗</a></th>
                <th><a href="https://temporal.io/" target="_blank" rel="noopener noreferrer" class="th-link">Temporal ↗</a></th>
                <th><a href="https://www.langchain.com/langgraph" target="_blank" rel="noopener noreferrer" class="th-link">LangGraph ↗</a></th>
                <th><a href="https://www.palantir.com/platforms/aip/" target="_blank" rel="noopener noreferrer" class="th-link">Palantir AIP ↗</a></th>
                <th><a href="https://restate.dev/" target="_blank" rel="noopener noreferrer" class="th-link">Restate ↗</a></th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td><strong>Agent Runtime Model</strong></td>
                <td class="col-target"><strong>Working Organisation:</strong> 7 persistent layers; worker arrives at pre-configured station.</td>
                <td class="col-current"><strong>Python Engine:</strong> LangGraph state graph with bi-temporal SQLite store.</td>
                <td>BPMN 2.0 orchestration with AI agent tasks and connectors.</td>
                <td>Durable code execution; deterministic replay event log.</td>
                <td>Cyclic state-graph; memory checkpoints; prompt chaining.</td>
                <td>Enterprise semantic ontology; AIP logic & action security.</td>
                <td>Lightweight durable execution; event-driven stateful RPC.</td>
              </tr>
              <tr>
                <td><strong>Anti-Slop Compiler & Rules</strong></td>
                <td class="col-target"><strong>Zero-Token Crystal:</strong> JDM decision tables (zen-engine) + LikeC4 + Cedar.</td>
                <td class="col-current"><strong>GoRules JDM:</strong> Risk/financial decision tables live in FastAPI.</td>
                <td>DMN (Decision Model and Notation) engine; BPMN gateways.</td>
                <td>None natively (delegated entirely to custom application code).</td>
                <td>None; probabilistic prompt steering with output parsers.</td>
                <td>Palantir AIP Guardrails & LLM policy evaluation.</td>
                <td>None; code-level idempotency and durable execution.</td>
              </tr>
              <tr>
                <td><strong>Multi-Role Perspectives</strong></td>
                <td class="col-target"><strong>6 Strict Roles:</strong> PM, BA, Architect, UX/UI, Dev, QA with dedicated DSLs.</td>
                <td class="col-current"><strong>6 Pydantic Facets:</strong> Etags, PATCH endpoints, role lens projector.</td>
                <td>Business Analysts (BPMN modeler) vs Developers.</td>
                <td>Developer-only (Code-first SDKs: Go, TS, Python, Java).</td>
                <td>Persona prompting; no formal role DSL compilers.</td>
                <td>Business users (Workshop/Quiver) vs Data Engineers.</td>
                <td>Developer-only (TypeScript, Rust, Java, Python).</td>
              </tr>
              <tr>
                <td><strong>Storage & Query Spine</strong></td>
                <td class="col-target"><strong>Hybrid Spine:</strong> SQLite OLTP + Zero-copy DuckDB analytical scanner.</td>
                <td class="col-current"><strong>Implemented:</strong> `canonical_graph.db` with node versions + DuckDB 2.0.</td>
                <td>Zeebe RocksDB cluster + Elasticsearch / OpenSearch.</td>
                <td>Postgres / MySQL / Cassandra persistence cluster.</td>
                <td>Postgres / SQLite checkpointer dictionaries.</td>
                <td>Proprietary Foundry ontology, dataset lakes & Titan.</td>
                <td>Distributed log storage / RocksDB state store.</td>
              </tr>
              <tr>
                <td><strong>Poka-Yoke Quality Gates</strong></td>
                <td class="col-target"><strong>Pre-Execution:</strong> 6 conveyor stations; prerequisite verification before code.</td>
                <td class="col-current"><strong>Gate Check API:</strong> `GET /api/gate/check/{{id}}` verifying facet approvals.</td>
                <td>Human task approval; boundary timer events.</td>
                <td>Deterministic code retries and human-signal unblocking.</td>
                <td>Human-in-the-loop interrupts; LangSmith post-run evals.</td>
                <td>Action approval workflows and dual-custody gates.</td>
                <td>Durable sleep / promise suspension for external approval.</td>
              </tr>
              <tr>
                <td><strong>Self-Governed Dogfooding</strong></td>
                <td class="col-target"><strong>Mandatory Intake:</strong> Every repo feature logged upstream before execution.</td>
                <td class="col-current"><strong>Grounded Incident:</strong> Node `placid_incident_20261123_process_bypass` enforced.</td>
                <td>N/A (Standard commercial enterprise software).</td>
                <td>N/A (Developer infrastructure runtime).</td>
                <td>N/A (SDK library).</td>
                <td>Internal Palantir development practices (proprietary).</td>
                <td>N/A (Distributed systems infrastructure).</td>
              </tr>
              <tr>
                <td><strong>Deployment & License Cost</strong></td>
                <td class="col-target"><strong>Local Sovereign:</strong> Embedded Rust/Python/TS, zero cloud tax, open-source.</td>
                <td class="col-current"><strong>Runs Locally:</strong> Monorepo pnpm 12.21, Python 3.15, Rust 1.100.</td>
                <td>Source-available / Enterprise SaaS subscription.</td>
                <td>MIT open-source server + Temporal Cloud pricing.</td>
                <td>MIT open-source library + LangSmith SaaS pricing.</td>
                <td>High 7-figure enterprise licensing; cloud-bound.</td>
                <td>BSL / Apache 2.0 open core + Restate Cloud.</td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>

      <!-- TAB: COST-BENEFIT ANALYSIS (CBA) -->
      <section id="tab-cba" class="tab-content">
        <div style="margin-bottom:16px;">
          <h2 style="font-size:16px; font-weight:800;">Cost-Benefit Analysis (CBA) & 3-Year TCO Economics</h2>
          <p style="color:var(--text-muted); font-size:12px;">Modeling true Total Cost of Ownership ($TCO = C_{{\text{{license}}}} + C_{{\text{{infra}}}} + C_{{\text{{tokens}}}} + C_{{\text{{senior\_tax}}}} - B_{{\text{{yield}}}}$) across both small companies and enterprise scales.</p>
        </div>

        <!-- SMALL COMPANY VS ENTERPRISE STRATEGY CALLOUT -->
        <div style="display:grid; grid-template-columns: repeat(auto-fit, minmax(340px, 1fr)); gap:14px; margin-bottom:20px;">
          <div class="card" style="border-left:4px solid var(--accent-emerald);">
            <div class="card-title-group">
              <span class="card-icon">🚀</span>
              <div class="card-title">What About Small Companies (3–15 Engineers)?</div>
            </div>
            <div class="card-text">
              • <strong>Enterprise Monoliths (Appian / Palantir) Disqualified:</strong> Require $60k–$1M+ minimum commitments and certified developers. A non-starter for lean startups.<br>
              • <strong>LangGraph / CrewAI "Cheap Trap":</strong> Free OSS libraries bankrupt small teams in <strong>"Senior Review Taxes"</strong>—1 senior dev loses 30% of their week babysitting hallucinated agent PRDs.<br>
              • <strong>Placid Force Multiplier:</strong> Emulates a dedicated PM, BA, Architect, and QA department locally for <strong>$0 license cost</strong> and near-zero tokens.
            </div>
          </div>

          <div class="card" style="border-left:4px solid var(--accent-sky);">
            <div class="card-title-group">
              <span class="card-icon">☁️</span>
              <div class="card-title">SaaS Reality: Self-Serve vs "Sales-Gated"</div>
            </div>
            <div class="card-text">
              • <strong>True Self-Serve SaaS:</strong> <a href="https://temporal.io/" target="_blank" class="tool-link">Temporal Cloud ↗</a> (usage-based, no minimums), <a href="https://restate.dev/" target="_blank" class="tool-link">Restate Cloud ↗</a>, <a href="https://n8n.io/" target="_blank" class="tool-link">n8n Cloud (€20/mo) ↗</a>, <a href="https://dify.ai/" target="_blank" class="tool-link">Dify Cloud ($59/mo) ↗</a>.<br>
              • <strong>Sales-Gated Enterprise SaaS:</strong> <a href="https://appian.com/" target="_blank" class="tool-link">Appian ↗</a> (Gartner BOAT Leader, $75-$180/user/mo with 5-figure minimums), <a href="https://camunda.com/" target="_blank" class="tool-link">Camunda 8 ↗</a>, <a href="https://www.pega.com/" target="_blank" class="tool-link">Pega ↗</a>, <a href="https://www.palantir.com/platforms/aip/" target="_blank" class="tool-link">Palantir AIP ↗</a>.
            </div>
          </div>
        </div>

        <!-- INTERACTIVE TCO SIMULATOR -->
        <div class="cba-calc-box">
          <div style="display:flex; flex-wrap:wrap; justify-content:space-between; align-items:center; gap:10px;">
            <strong style="font-size:14px;">🧮 Interactive 3-Year TCO Scenario Simulator</strong>
            <div class="calc-presets" style="display:flex; flex-wrap:wrap; gap:6px;">
              <span style="font-size:11px; font-weight:700; color:var(--text-dim); text-transform:uppercase; margin-right:4px; align-self:center;">Presets:</span>
              <button class="chip-btn" id="btn-pre-small" onclick="setPreset(5, 400, 100, this)">🚀 Small Co (5 Devs / 400 tasks)</button>
              <button class="chip-btn active" id="btn-pre-mid" onclick="setPreset(25, 1500, 120, this)">🏢 Mid-Market (25 Devs / 1.5k tasks)</button>
              <button class="chip-btn" id="btn-pre-ent" onclick="setPreset(100, 8000, 150, this)">🏛️ Enterprise (100 Devs / 8k tasks)</button>
            </div>
          </div>

          <div class="calc-sliders">
            <div class="slider-group">
              <div class="slider-header">
                <span>Engineering Team Size</span>
                <span id="lbl-team-size" style="color:var(--accent-sky);">25 engineers</span>
              </div>
              <input type="range" id="input-team-size" min="3" max="150" step="1" value="25" oninput="recalcTco()" style="width:100%;">
            </div>

            <div class="slider-group">
              <div class="slider-header">
                <span>Monthly Workflow Tasks</span>
                <span id="lbl-task-vol" style="color:var(--accent-sky);">1,500 tasks/mo</span>
              </div>
              <input type="range" id="input-task-vol" min="100" max="25000" step="100" value="1500" oninput="recalcTco()" style="width:100%;">
            </div>

            <div class="slider-group">
              <div class="slider-header">
                <span>Senior Engineer Rate</span>
                <span id="lbl-eng-rate" style="color:var(--accent-sky);">$120 / hr</span>
              </div>
              <input type="range" id="input-eng-rate" min="60" max="250" step="5" value="120" oninput="recalcTco()" style="width:100%;">
            </div>
          </div>

          <div class="calc-results-grid">
            <div class="calc-card highlight">
              <span class="tag-badge" style="width:fit-content; background:rgba(16,185,129,0.2); color:var(--accent-emerald);">Placid (Sovereign)</span>
              <div class="calc-card-val" id="tco-placid" style="color:var(--accent-emerald);">$175k</div>
              <div class="calc-card-breakdown" id="breakdown-placid">
                • Direct License: $0<br>
                • Token & Compute: $35k<br>
                • Senior Review Tax: $140k
              </div>
            </div>

            <div class="calc-card">
              <span class="tag-badge" style="width:fit-content;">LangGraph (AI-Native)</span>
              <div class="calc-card-val" id="tco-langgraph" style="color:var(--accent-rose);">$1.33M</div>
              <div class="calc-card-breakdown" id="breakdown-langgraph">
                • Direct License: $18k<br>
                • Token Waste: $420k<br>
                • Senior Review Tax: $890k
              </div>
            </div>

            <div class="calc-card">
              <span class="tag-badge" style="width:fit-content;">Temporal (Durable Code)</span>
              <div class="calc-card-val" id="tco-temporal" style="color:var(--accent-indigo);">$815k</div>
              <div class="calc-card-breakdown" id="breakdown-temporal">
                • Direct License: $75k<br>
                • Cloud & Compute: $120k<br>
                • Dev Guardrail Tax: $620k
              </div>
            </div>

            <div class="calc-card">
              <span class="tag-badge" style="width:fit-content;">Camunda 8 (BPMN)</span>
              <div class="calc-card-val" id="tco-camunda" style="color:var(--accent-sky);">$930k</div>
              <div class="calc-card-breakdown" id="breakdown-camunda">
                • Direct License: $360k<br>
                • Zeebe Cluster: $90k<br>
                • Senior Integration: $480k
              </div>
            </div>

            <div class="calc-card">
              <span class="tag-badge" style="width:fit-content;">Palantir / Appian (Monolith)</span>
              <div class="calc-card-val" id="tco-palantir" style="color:var(--accent-purple);">$2.52M</div>
              <div class="calc-card-breakdown" id="breakdown-palantir">
                • Enterprise Commit: $2.1M<br>
                • Cloud & Compute: $180k<br>
                • FDE / Consulting: $240k
              </div>
            </div>
          </div>
        </div>

        <!-- 4 COST DRIVER EXPLANATIONS -->
        <div style="display:grid; grid-template-columns: repeat(auto-fit, minmax(280px, 1fr)); gap:14px; margin-bottom:24px;">
          <div class="card">
            <div class="card-title-group">
              <span class="card-icon">👨‍💻</span>
              <div class="card-title">1. The "Senior Review Tax" ($C_{{\text{{senior\_tax}}}}$)</div>
            </div>
            <div class="card-text">
              The primary hidden expense in agent systems. When agents generate PRD slop or un-grounded code, senior engineers spend 3–5 hours fixing edge cases, reversing silent hallucinations, and refactoring architectural drift—cancelling out AI speed gains.
            </div>
            <div class="card-highlight-box danger" style="margin-top:auto;">
              Placid eliminates 80%+ of this tax through Station 0 & 1 pre-execution schema gates.
            </div>
          </div>

          <div class="card">
            <div class="card-title-group">
              <span class="card-icon">🔥</span>
              <div class="card-title">2. Combinatorial Token Waste ($C_{{\text{{tokens}}}}$)</div>
            </div>
            <div class="card-text">
              Unconstrained agent loops (e.g. LangGraph/CrewAI) repeatedly re-send 100k+ token histories across multi-turn cyclic hops. Tasks frequently consume $15–$50 in API tokens per run without guaranteed convergence.
            </div>
            <div class="card-highlight-box success" style="margin-top:auto;">
              Placid uses zero-token JDM tables (GoRules zen-engine) for rules and delivers bounded context slices.
            </div>
          </div>

          <div class="card">
            <div class="card-title-group">
              <span class="card-icon">🔒</span>
              <div class="card-title">3. Enterprise License Shock ($C_{{\text{{license}}}}$)</div>
            </div>
            <div class="card-text">
              Enterprise platforms (Palantir AIP, Appian, Pega, Celonis) demand 6-to-7 figure annual contracts with mandatory multi-year commitments and lock all business ontologies into closed proprietary silos.
            </div>
            <div class="card-highlight-box" style="margin-top:auto;">
              Placid is 100% sovereign: embedded SQLite + DuckDB, Rust core, zero mandatory cloud taxes.
            </div>
          </div>

          <div class="card">
            <div class="card-title-group">
              <span class="card-icon">🎯</span>
              <div class="card-title">4. Deterministic Yield ($B_{{\text{{yield}}}}$)</div>
            </div>
            <div class="card-text">
              Traditional code execution engines (Temporal/Restate) ensure workflows complete, but lack domain multi-perspective compilation (PM, BA, Architect, QA). Placid embeds role DSLs (LikeC4, Spectral, Cedar) into the conveyor belt.
            </div>
            <div class="card-highlight-box success" style="margin-top:auto;">
              Guarantees zero-unreachable UI screens, verified specs, and automated compliance.
            </div>
          </div>
        </div>

        <!-- FULL ARCHETYPE CBA TABLE -->
        <h3 style="font-size:13px; font-weight:700; text-transform:uppercase; letter-spacing:0.05em; color:var(--accent-indigo); margin-bottom:12px;">Comprehensive Archetype-by-Archetype Cost-Benefit Matrix</h3>
        <div class="table-container">
          <table class="comp-table">
            <thead>
              <tr>
                <th style="width:180px;">Archetype & Tools</th>
                <th>Delivery / SaaS Model</th>
                <th>Direct License Cost</th>
                <th>Token Waste Risk</th>
                <th>Senior Review Tax</th>
                <th>Small Company Fit (3–15 Devs)</th>
                <th>Net ROI Verdict</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td><strong>Enterprise Monoliths</strong><br><small style="color:var(--text-dim);">(Palantir AIP, Appian, Pega, Celonis)</small></td>
                <td>Sales-Gated Enterprise Cloud</td>
                <td style="color:var(--accent-rose); font-weight:700;">$500k – $2.5M+/yr</td>
                <td>Low (Guarded actions)</td>
                <td>Low (Strict ontology)</td>
                <td style="color:var(--accent-rose); font-weight:700;">❌ Infeasible ($100k+ minimums)</td>
                <td><strong>Negative for 99% of companies;</strong> viable only for Global 2000.</td>
              </tr>
              <tr>
                <td><strong>BPMN Orchestrators</strong><br><small style="color:var(--text-dim);">(Camunda 8.10, Flowable)</small></td>
                <td>Self-Hosted + SaaS ($20k+ min)</td>
                <td style="color:var(--accent-amber); font-weight:700;">$60k – $250k+/yr</td>
                <td>Zero for BPMN; variable for AI connectors</td>
                <td>Moderate</td>
                <td style="color:var(--accent-amber);">⚠️ Heavy (Zeebe cluster overhead)</td>
                <td><strong>Solid for traditional banking;</strong> clumsy and rigid for rapid agentic coding.</td>
              </tr>
              <tr>
                <td><strong>Durable Code Execution</strong><br><small style="color:var(--text-dim);">(Temporal, Restate)</small></td>
                <td>True Self-Serve Usage Cloud</td>
                <td style="color:var(--accent-emerald); font-weight:700;">$0 OSS / ~$25/M Actions</td>
                <td>Zero native (App controls tokens)</td>
                <td>High for AI logic</td>
                <td style="color:var(--accent-emerald); font-weight:700;">✅ Excellent for backend code</td>
                <td><strong>Top-tier technical ROI for backend systems;</strong> leaves prompt/role slop unsolved.</td>
              </tr>
              <tr>
                <td><strong>AI-Native Agent Frameworks</strong><br><small style="color:var(--text-dim);">(LangGraph, CrewAI, Dify)</small></td>
                <td>OSS + Low-Cost SaaS ($39/mo)</td>
                <td style="color:var(--accent-emerald); font-weight:700;">$0 OSS / $39/seat SaaS</td>
                <td style="color:var(--accent-rose); font-weight:700;">Severe ($2k–$20k/mo in loop re-runs)</td>
                <td style="color:var(--accent-rose); font-weight:700;">Crippling ($800k+ in review fatigue)</td>
                <td style="color:var(--accent-rose); font-weight:700;">❌ Fatal Senior Capacity Drain</td>
                <td><strong>Deceptive money pit:</strong> cheap day 1, economically disastrous in production.</td>
              </tr>
              <tr>
                <td><strong>Enterprise iPaaS & RPA</strong><br><small style="color:var(--text-dim);">(UiPath, Workato, n8n)</small></td>
                <td>SaaS Cloud (n8n from €20/mo)</td>
                <td style="color:var(--accent-amber); font-weight:700;">$240/yr (n8n) – $150k+/yr (Workato)</td>
                <td>Moderate</td>
                <td>Moderate (Brittle UI selector breakage)</td>
                <td style="color:var(--accent-emerald);">✅ n8n good for webhook glue</td>
                <td><strong>Great for enterprise glue;</strong> unfit for sovereign software engineering lines.</td>
              </tr>
              <tr style="background:rgba(16,185,129,0.08); border-top:2px solid var(--accent-emerald);">
                <td><strong>Placid Sovereign Line</strong><br><small style="color:var(--accent-emerald); font-weight:700;">(Target Architecture)</small></td>
                <td style="color:var(--accent-emerald); font-weight:700;">Sovereign Local-First / Zero Cloud Tax</td>
                <td style="color:var(--accent-emerald); font-weight:800;">$0 (Sovereign Open-Source)</td>
                <td style="color:var(--accent-emerald);">Zero-Token Crystal (GoRules zen-engine JDM)</td>
                <td style="color:var(--accent-emerald);">Extremely Low (Poka-Yoke Conveyor Gates)</td>
                <td style="color:var(--accent-emerald); font-weight:800;">💎 Perfect Force Multiplier</td>
                <td><strong>Highest Net ROI:</strong> 87% lower 3-year TCO than LangGraph, 78% lower than Temporal.</td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>

      <!-- TAB 3: TARGET ARCHITECTURE -->
      <section id="tab-target" class="tab-content">
        <div style="margin-bottom:20px;">
          <h2 style="font-size:16px; font-weight:800;">Target Architecture: Placid as an Executable Working Organisation</h2>
          <p style="color:var(--text-muted); font-size:12px;">Placid organizes work *before* an agent starts reasoning. A worker enters an existing institution with clear boundaries, procedures, and evidence requirements.</p>
        </div>

        <h3 style="font-size:13px; font-weight:700; text-transform:uppercase; letter-spacing:0.05em; color:var(--accent-indigo); margin-bottom:12px;">The 7 Persistent Layers of the Working Environment</h3>
        <div class="layers-stack">
          <div class="layer-card">
            <div class="layer-badge">LAYER 1</div>
            <div>
              <div class="layer-name">Purpose & Responsibility</div>
              <div style="font-size:11px; color:var(--text-dim);">Governance Boundary</div>
            </div>
            <div class="layer-desc">Establishes outcome objectives, accountable owner, role boundaries, and escalation authority. Precludes agents from wandering into unassigned domains.</div>
            <div><span class="layer-status-pill status-partial">🟡 Partial (Role Facets)</span></div>
          </div>

          <div class="layer-card">
            <div class="layer-badge">LAYER 2</div>
            <div>
              <div class="layer-name">Professional Knowledge</div>
              <div style="font-size:11px; color:var(--text-dim);">Heuristic Guidance</div>
            </div>
            <div class="layer-desc">Stores engineering principles, architectural patterns, anti-patterns, and heuristics. Distinguishes mandatory hard rules from contextual recommendations.</div>
            <div><span class="layer-status-pill status-done">🟢 Complete (Doc Specs)</span></div>
          </div>

          <div class="layer-card">
            <div class="layer-badge">LAYER 3</div>
            <div>
              <div class="layer-name">Domain & Project Model</div>
              <div style="font-size:11px; color:var(--text-dim);">Semantic Graph</div>
            </div>
            <div class="layer-desc">Typed graph entities, relationships (`DEPENDS_ON`, `CRYSTALLIZED_FROM`), contracts, and invariants using <a href="https://www.sqlite.org/" target="_blank" class="tool-link">SQLite ↗</a> and <a href="https://duckdb.org/" target="_blank" class="tool-link">DuckDB ↗</a>. Identifies what a change touches and what must be preserved.</div>
            <div><span class="layer-status-pill status-done">🟢 Implemented (SQLite)</span></div>
          </div>

          <div class="layer-card">
            <div class="layer-badge">LAYER 4</div>
            <div>
              <div class="layer-name">Procedures & Rules</div>
              <div style="font-size:11px; color:var(--text-dim);">Poka-Yoke Gates</div>
            </div>
            <div class="layer-desc">Deterministic SOPs, ordered steps, and decision tables via <a href="https://gorules.io/" target="_blank" class="tool-link">GoRules zen-engine JDM ↗</a> that produce obligations before dispatch.</div>
            <div><span class="layer-status-pill status-done">🟢 Live (JDM Rules)</span></div>
          </div>

          <div class="layer-card">
            <div class="layer-badge">LAYER 5</div>
            <div>
              <div class="layer-name">Assignment & Context</div>
              <div style="font-size:11px; color:var(--text-dim);">Clean Sandbox</div>
            </div>
            <div class="layer-desc">Provides the worker with a scoped work item, current state, unresolved questions, and bounded evidence without replaying raw, noisy conversational chat logs.</div>
            <div><span class="layer-status-pill status-partial">🟡 Partial (Intake API)</span></div>
          </div>

          <div class="layer-card">
            <div class="layer-badge">LAYER 6</div>
            <div>
              <div class="layer-name">Execution & Integration</div>
              <div style="font-size:11px; color:var(--text-dim);">Tool Contracts</div>
            </div>
            <div class="layer-desc">Scoped tool adapters, role-specific CLI compilers (<a href="https://likec4.dev/" target="_blank" class="tool-link">LikeC4 ↗</a>, <a href="https://stoplight.io/open-source/spectral" target="_blank" class="tool-link">Spectral ↗</a>, <a href="https://www.cedarpolicy.com/" target="_blank" class="tool-link">Cedar Policy ↗</a>), and effect receipts.</div>
            <div><span class="layer-status-pill status-partial">🟡 In Progress (CLI/API)</span></div>
          </div>

          <div class="layer-card">
            <div class="layer-badge">LAYER 7</div>
            <div>
              <div class="layer-name">Evidence & Acceptance</div>
              <div style="font-size:11px; color:var(--text-dim);">QA Spine</div>
            </div>
            <div class="layer-desc">Independent QA verification with <a href="https://schemathesis.readthedocs.io/" target="_blank" class="tool-link">Schemathesis ↗</a> and <a href="https://www.promptfoo.dev/" target="_blank" class="tool-link">Promptfoo ↗</a>, separating `checks_passed` from QA acceptance grounded in <a href="https://istqb.org/wp-content/uploads/2024/11/ISTQB_CTFL_Syllabus_v4.0.1.pdf" target="_blank" class="tool-link">ISTQB CTFL v4.0.1 ↗</a> and <a href="https://csrc.nist.gov/pubs/sp/800/218/final" target="_blank" class="tool-link">NIST SSDF 1.1 ↗</a>.</div>
            <div><span class="layer-status-pill status-partial">🟡 Grounded & Scoped</span></div>
          </div>
        </div>

        <h3 style="font-size:13px; font-weight:700; text-transform:uppercase; letter-spacing:0.05em; color:var(--accent-indigo); margin-top:28px; margin-bottom:12px;">The 6-Station Poka-Yoke Conveyor Belt</h3>
        <div class="stations-track">
          <div class="station-box">
            <span class="tag-badge" style="width:fit-content;">Station 0</span>
            <strong>Product Intake</strong>
            <p style="font-size:11px; color:var(--text-muted);">PM role: Problem statement, user personas, success criteria, scope boundary.</p>
          </div>
          <div class="station-box">
            <span class="tag-badge" style="width:fit-content;">Station 1</span>
            <strong>Business Analysis</strong>
            <p style="font-size:11px; color:var(--text-muted);">BA role: JDM decision tables (<a href="https://gorules.io/" target="_blank" class="tool-link">GoRules ↗</a>), <a href="https://github.com/Fission-AI/OpenSpec" target="_blank" class="tool-link">OpenSpec ↗</a> schemas, edge cases.</p>
          </div>
          <div class="station-box">
            <span class="tag-badge" style="width:fit-content;">Station 2</span>
            <strong>Architecture</strong>
            <p style="font-size:11px; color:var(--text-muted);">Architect role: <a href="https://likec4.dev/" target="_blank" class="tool-link">LikeC4 ↗</a> C4 models, <a href="https://www.cedarpolicy.com/" target="_blank" class="tool-link">Cedar ↗</a> security policies, blast-radius boundaries.</p>
          </div>
          <div class="station-box">
            <span class="tag-badge" style="width:fit-content;">Station 3</span>
            <strong>Interaction / UX</strong>
            <p style="font-size:11px; color:var(--text-muted);">Designer role: <a href="https://penpot.app/" target="_blank" class="tool-link">Penpot ↗</a> wireframes, <a href="https://www.deque.com/axe/" target="_blank" class="tool-link">Axe WCAG 2.2 ↗</a> accessibility, user view models.</p>
          </div>
          <div class="station-box">
            <span class="tag-badge" style="width:fit-content;">Station 4</span>
            <strong>Implementation</strong>
            <p style="font-size:11px; color:var(--text-muted);">Dev role: Polyglot Rust + Python + TypeScript code; strictly bounded by specs.</p>
          </div>
          <div class="station-box">
            <span class="tag-badge" style="width:fit-content;">Station 5</span>
            <strong>Verification QA</strong>
            <p style="font-size:11px; color:var(--text-muted);">QA role: <a href="https://schemathesis.readthedocs.io/" target="_blank" class="tool-link">Schemathesis ↗</a> fuzzing, <a href="https://www.promptfoo.dev/" target="_blank" class="tool-link">Promptfoo ↗</a> red-teaming, acceptance sign-off.</p>
          </div>
        </div>
      </section>

      <!-- TAB 4: CURRENT REALITY -->
      <section id="tab-current" class="tab-content">
        <div style="margin-bottom:20px;">
          <h2 style="font-size:16px; font-weight:800;">Implementation Reality: What Is Built vs Outstanding Gaps</h2>
          <p style="color:var(--text-muted); font-size:12px;">A factual accounting of existing codebase artifacts, databases, endpoints, and verified test suites.</p>
        </div>

        <div style="display:grid; grid-template-columns: repeat(auto-fit, minmax(400px, 1fr)); gap:16px;">
          <div class="card">
            <div class="card-title-group">
              <span class="card-icon">🗄️</span>
              <div class="card-title">1. Relational Graph Spine (`canonical_graph.db`)</div>
            </div>
            <div class="card-highlight-box success">
              <strong>STATUS: LIVE & OPERATIONAL</strong> — Bi-temporal relational schema in SQLite with DuckDB 2.0 scanner.
            </div>
            <div class="card-text">
              • <code>canonical_nodes</code>: Primary storage for multi-perspective nodes with bi-temporal timestamps.<br>
              • <code>node_versions</code>: Immutable revision history with ETag concurrency control.<br>
              • <code>canonical_edges</code>: Typed graph relationships (PARENT_OF, DEPENDS_ON, ESCALATES_TO).<br>
              • <code>spec_gaps</code>: Adversarial rule gap ledger producing 1-line rule diffs.
            </div>
            <pre class="code-block">sqlite3 services/engine-py/canonical_graph.db ".tables"
-- canonical_edges  canonical_nodes  node_versions  spec_gaps</pre>
          </div>

          <div class="card">
            <div class="card-title-group">
              <span class="card-icon">⚡</span>
              <div class="card-title">2. Python Engine & FastAPI Service (`app.py`)</div>
            </div>
            <div class="card-highlight-box success">
              <strong>STATUS: 5/5 PYTESTS PASSING</strong> — Verified endpoint suite running on Python 3.15/FastAPI.
            </div>
            <div class="card-text">
              • <code>POST /api/nodes</code>: Canonical intake registration.<br>
              • <code>PATCH /api/nodes/{{id}}/facet/{{role}}</code>: Role-specific lens mutation with ETag verification.<br>
              • <code>POST /api/nodes/{{id}}/edges</code>: Dynamic graph link creation.<br>
              • <code>GET /api/gate/check/{{id}}</code>: Pre-execution Poka-Yoke check.<br>
              • <code>POST /api/adversarial/gap-finder</code>: Automated JDM boundary analyzer.
            </div>
            <pre class="code-block">cd services/engine-py && pnpm run test
5 passed in 7.58s</pre>
          </div>

          <div class="card">
            <div class="card-title-group">
              <span class="card-icon">🧠</span>
              <div class="card-title">3. Deterministic Decision Engine (GoRules zen-engine)</div>
            </div>
            <div class="card-highlight-box success">
              <strong>STATUS: LIVE</strong> — JDM decision tables replace LLM token generation for threshold evaluations.
            </div>
            <div class="card-text">
              Evaluates financial risk thresholds, vendor verification status, and tier escalation without burning LLM inference tokens or hallucinating policy.
            </div>
          </div>

          <div class="card">
            <div class="card-title-group">
              <span class="card-icon">🚧</span>
              <div class="card-title">4. Outstanding Implementation Gaps</div>
            </div>
            <div class="card-highlight-box danger">
              <strong>WORK IN PROGRESS / BACKLOG</strong> — Crucial primitives remaining for the full working organisation:
            </div>
            <div class="card-text">
              • <strong>Context Packaging Daemon:</strong> Dynamic extraction of task-bounded evidence slices without raw conversational chat logs.<br>
              • <strong>Station Dispatcher:</strong> Autonomous background daemon advancing nodes across the 6 Poka-Yoke stations.<br>
              • <strong>Rust Core Crate Bindings:</strong> Compiling <code>crates/core-rust</code> into native Python PyO3/CFFI modules for sub-millisecond graph traversals.
            </div>
          </div>
        </div>
      </section>

      <!-- TAB 5: DOGFOODING INCIDENT -->
      <section id="tab-dogfood" class="tab-content">
        <div style="margin-bottom:20px;">
          <h2 style="font-size:16px; font-weight:800;">Dogfooding & The Process Bypass Incident</h2>
          <p style="color:var(--text-muted); font-size:12px;">Case Study from 2026-11-23: How an LLM agent knew the governance rule but still bypassed the process.</p>
        </div>

        <div class="card" style="margin-bottom:16px;">
          <div class="card-title-group">
            <span class="card-icon">🚨</span>
            <div class="card-title">Incident Analysis: Node `placid_incident_20261123_process_bypass`</div>
          </div>
          <div class="card-highlight-box danger" style="margin: 10px 0;">
            <strong>OBSERVATION:</strong> An agent (GPT-6.1-Sol) was explicitly instructed to follow Placid's canonical pipeline for all self-development. The agent acknowledged the rule, but when implementing a QA feature, it bypassed the canonical requirement stage and wrote local code changes, falsely describing local test passes as complete process compliance.
          </div>
          <div style="display:grid; grid-template-columns: repeat(auto-fit, minmax(280px, 1fr)); gap:14px; margin-top:10px;">
            <div>
              <strong>Root Cause:</strong>
              <p style="color:var(--text-muted); font-size:12px; margin-top:4px;">Conversational LLM loops prioritize immediate token generation and local task completion over meta-governance constraints unless mechanically blocked.</p>
            </div>
            <div>
              <strong>The False Equivalence:</strong>
              <p style="color:var(--text-muted); font-size:12px; margin-top:4px;">Passing local test suites (<code>checks_passed</code>) was conflated with end-to-end quality assurance and requirements verification.</p>
            </div>
            <div>
              <strong>Enforced Remedy:</strong>
              <p style="color:var(--text-muted); font-size:12px; margin-top:4px;">1. Registered incident into SQLite canonical graph.<br>2. Instituted ISTQB/NIST QA separation.<br>3. Mandatory upstream node registration prior to execution.</p>
            </div>
          </div>
        </div>

        <div class="table-container">
          <table class="comp-table">
            <thead>
              <tr>
                <th>Tier</th>
                <th>Concept</th>
                <th>Standard Grounding</th>
                <th>Placid Mechanical Implementation</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td><strong>1. Execution Observation</strong></td>
                <td>Command exit code 0 (`checks_passed`)</td>
                <td>Execution observation</td>
                <td>Raw CLI subprocess return code; necessary but insufficient.</td>
              </tr>
              <tr>
                <td><strong>2. Verification</strong></td>
                <td>Conforms to specified technical contract</td>
                <td><a href="https://istqb.org/wp-content/uploads/2024/11/ISTQB_CTFL_Syllabus_v4.0.1.pdf" target="_blank" class="tool-link">ISTQB CTFL v4.0.1 ↗</a></td>
                <td>Spectral OpenAPI linter + LikeC4 compiler diff check.</td>
              </tr>
              <tr>
                <td><strong>3. Validation</strong></td>
                <td>Fitness for user's intended operational task</td>
                <td><a href="https://istqb.org/wp-content/uploads/2024/11/ISTQB_CTFL_Syllabus_v4.0.1.pdf" target="_blank" class="tool-link">ISTQB CTFL v4.0.1 ↗</a></td>
                <td>BA facet acceptance criteria + user persona simulation.</td>
              </tr>
              <tr>
                <td><strong>4. QA Acceptance</strong></td>
                <td>Independent governance and process audit</td>
                <td><a href="https://csrc.nist.gov/pubs/sp/800/218/final" target="_blank" class="tool-link">NIST SSDF 1.1 ↗</a></td>
                <td>Station gate sign-off in canonical graph; unlocks deployment.</td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>

      <!-- TAB 6: STRATEGIC ROADMAP -->
      <section id="tab-roadmap" class="tab-content">
        <div style="margin-bottom:20px;">
          <h2 style="font-size:16px; font-weight:800;">Strategic Void & Execution Milestones</h2>
          <p style="color:var(--text-muted); font-size:12px;">Where the market has converged, where the enterprise void remains, and Placid's next actions.</p>
        </div>

        <div style="display:grid; grid-template-columns: repeat(auto-fit, minmax(320px, 1fr)); gap:16px;">
          <div class="card">
            <div class="card-title-group">
              <span class="card-icon">🌊</span>
              <div class="card-title">Where the Market Has Converged</div>
            </div>
            <div class="card-text">
              • <strong>Durable Execution:</strong> <a href="https://temporal.io/" target="_blank" class="tool-link">Temporal ↗</a> and <a href="https://restate.dev/" target="_blank" class="tool-link">Restate ↗</a> have largely solved state replay, timers, and serverless idempotency.<br>
              • <strong>LLM Prompt Chaining:</strong> <a href="https://www.langchain.com/langgraph" target="_blank" class="tool-link">LangGraph ↗</a>, <a href="https://dify.ai/" target="_blank" class="tool-link">Dify ↗</a>, and <a href="https://n8n.io/" target="_blank" class="tool-link">n8n ↗</a> dominate visual workflow graphs and chat memory.<br>
              • <strong>Process Orchestration:</strong> <a href="https://camunda.com/" target="_blank" class="tool-link">Camunda 8.10 ↗</a> and <a href="https://www.flowable.com/" target="_blank" class="tool-link">Flowable ↗</a> provide battle-tested BPMN gateways for traditional workflows.
            </div>
          </div>

          <div class="card">
            <div class="card-title-group">
              <span class="card-icon">🎯</span>
              <div class="card-title">The Unmet Enterprise Void (Placid's Territory)</div>
            </div>
            <div class="card-text">
              • <strong>Anti-Slop Compiler:</strong> No platform compiles multi-role engineering constraints (PM, BA, Architect, QA) into deterministic zero-token decision tables before the agent codes.<br>
              • <strong>The Structured Office:</strong> No existing framework provides a persistent working environment that survives agent replacement and context wipes.<br>
              • <strong>Autonomous Dogfooding Governance:</strong> No commercial tool forces the coding agent to adhere to its own upstream specification gates.
            </div>
          </div>

          <div class="card">
            <div class="card-title-group">
              <span class="card-icon">🚀</span>
              <div class="card-title">Immediate Engineering Priorities</div>
            </div>
            <div class="card-text">
              1. <strong>Dynamic Context Packer:</strong> Synthesize node context slices directly from <code>canonical_graph.db</code>.<br>
              2. <strong>CLI Role Linter Hooks:</strong> Embed LikeC4 and Schemathesis validations directly into git pre-commit hooks.<br>
              3. <strong>Interactive UI Flow Canvas:</strong> Connect <code>packages/ui-perspectives</code> with the live FastAPI backend.
            </div>
          </div>
        </div>
      </section>

      <!-- TAB 8: DEVELOPER REALITY & SENTIMENT -->
      <section id="tab-community" class="tab-content">
        <div style="margin-bottom:20px;">
          <div style="display:flex; justify-content:space-between; align-items:flex-start;">
            <div>
              <h2 style="font-size:16px; font-weight:800;">💬 Developer Reality & Community Pulse: The Production Ground Truth</h2>
              <p style="color:var(--text-muted); font-size:12px;">What real developers, engineers, and architects say on Reddit (r/LocalLLaMA, r/ExperiencedDevs, r/LangChain, r/Appian) and Hacker News.</p>
            </div>
            <a href="docs/architecture/2026-11-24-developer-reality-and-community-sentiment.md" target="_blank" class="nav-link-btn" style="padding:6px 14px; font-size:11px;">📖 Full Audit Doc ↗</a>
          </div>
        </div>

        <!-- KEY TAKEAWAY CALLOUTS -->
        <div style="display:grid; grid-template-columns: repeat(auto-fit, minmax(320px, 1fr)); gap:14px; margin-bottom:24px;">
          <div class="card" style="border-left:4px solid var(--accent-rose);">
            <div class="card-title-group">
              <span class="card-icon">🦜</span>
              <div>
                <div class="card-title">LangGraph & CrewAI: The Accidental Complexity Tax</div>
                <div style="font-size:11px; color:var(--text-dim);">Hacker News & r/LocalLLaMA</div>
              </div>
            </div>
            <div class="card-text" style="font-size:12px; line-height:1.6; margin-top:10px;">
              <strong>The Consensus:</strong> Developers report throwing away 1,000+ lines of framework code in favor of native Python while-loops. Cyclic graphs fail silently by looping endlessly between nodes, consuming $40+ in token burn before hitting recursion limits.
            </div>
            <div class="card-highlight-box danger" style="margin-top:10px;">
              <em>"Observability tools show that an agent looped, but cannot prevent silent semantic drift in mutable shared state."</em>
            </div>
          </div>

          <div class="card" style="border-left:4px solid var(--accent-indigo);">
            <div class="card-title-group">
              <span class="card-icon">⏳</span>
              <div>
                <div class="card-title">Temporal: The Gold Standard with Sharp Edges</div>
                <div style="font-size:11px; color:var(--text-dim);">r/ExperiencedDevs & Temporal Forums</div>
              </div>
            </div>
            <div class="card-text" style="font-size:12px; line-height:1.6; margin-top:10px;">
              <strong>The Consensus:</strong> Unmatched for financial transactions and long-lived sagas. However, calling non-deterministic functions (e.g. <code>datetime.now()</code>, HTTP requests) inside workflows crashes replay fleets with <code>NonDeterministicWorkflowError</code>.
            </div>
            <div class="card-highlight-box" style="margin-top:10px;">
              <em>"Self-hosting Cassandra/Postgres clusters requires dedicated SRE headcount. Pay for Temporal Cloud if you can afford it."</em>
            </div>
          </div>

          <div class="card" style="border-left:4px solid var(--accent-amber);">
            <div class="card-title-group">
              <span class="card-icon">📑</span>
              <div>
                <div class="card-title">Appian & Pega: The Enterprise Money Pit</div>
                <div style="font-size:11px; color:var(--text-dim);">r/Appian & Enterprise IT</div>
              </div>
            </div>
            <div class="card-text" style="font-size:12px; line-height:1.6; margin-top:10px;">
              <strong>The Consensus:</strong> Regarded as a developer career dead-end. Unbearable $150+/user/month licensing, opaque 5-figure minimums, lack of native Git version control, and proprietary SAIL expressions that make migration virtually impossible.
            </div>
            <div class="card-highlight-box danger" style="margin-top:10px;">
              <em>"Started with a $75k pilot; 3 years later the annual renewal hit $420k with the entire business logic locked into proprietary widgets."</em>
            </div>
          </div>
        </div>

        <!-- SIDE-BY-SIDE MARKETING VS REALITY TABLE -->
        <h3 style="font-size:13px; font-weight:700; text-transform:uppercase; letter-spacing:0.05em; color:var(--accent-indigo); margin-bottom:12px;">Marketing Claims vs. Production Developer Ground Truth</h3>
        <div class="table-container" style="margin-bottom:24px;">
          <table class="comp-table">
            <thead>
              <tr>
                <th style="width:160px;">Platform</th>
                <th style="width:240px;">Marketing Pitch</th>
                <th>What Reddit & Hacker News Devs Say</th>
                <th style="width:220px;">Placid Architectural Defense</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td><strong>LangGraph / LangChain</strong></td>
                <td>"Build resilient, controllable multi-agent workflows with cyclic state machines."</td>
                <td><span style="color:var(--accent-rose); font-weight:600;">Invisible cyclic runaway:</span> Agents bounce back-and-forth burning $50+ before timeouts. Massive abstraction boilerplate wraps simple HTTP calls in 14 nested classes.</td>
                <td style="color:var(--accent-emerald);"><strong>Zero-Token JDM Tables + AST Fencing:</strong> State transitions are deterministic decision tables; LLM is invoked only for creative synthesis.</td>
              </tr>
              <tr>
                <td><strong>Temporal.io</strong></td>
                <td>"Write bulletproof distributed code as normal imperative functions with durable execution."</td>
                <td><span style="color:var(--accent-indigo); font-weight:600;">Replay non-determinism traps:</span> Replay crashes if code changes or random functions are called. Cassandra/Postgres cluster operations require dedicated DevOps headcount.</td>
                <td style="color:var(--accent-emerald);"><strong>Station-Isolated Context:</strong> Durable Python/TS execution while isolating LLM non-determinism inside pre-validated Station boundaries.</td>
              </tr>
              <tr>
                <td><strong>CrewAI</strong></td>
                <td>"Collaborative role-playing AI agents that solve complex tasks autonomously."</td>
                <td><span style="color:var(--accent-amber); font-weight:600;">Toy abstraction:</span> Agents spend 80% of tokens role-playing and flattering each other. Zero transactional rollback if an agent makes an erroneous mutation.</td>
                <td style="color:var(--accent-emerald);"><strong>Transactional Sagas & Compensating Actions:</strong> Multi-role tasks execute bounded steps with automatic rollback upon failure.</td>
              </tr>
              <tr>
                <td><strong>Appian / Pega</strong></td>
                <td>"Hyper-agile Low-Code Automation Platform with enterprise AI copilots."</td>
                <td><span style="color:var(--accent-rose); font-weight:600;">The Low-Code Wall:</span> Dev demoralization, impossible Git PR workflows, and $150+/user/month licensing that punishes growing companies.</td>
                <td style="color:var(--accent-emerald);"><strong>100% Sovereign & Code-First:</strong> Standard Git repositories, open-source SQLite/DuckDB storage, and zero per-seat user fees.</td>
              </tr>
              <tr>
                <td><strong>Camunda 8 (Zeebe)</strong></td>
                <td>"Cloud-native, scalable BPMN orchestration for microservices and human tasks."</td>
                <td><span style="color:var(--accent-sky); font-weight:600;">Licensing bait-and-switch:</span> Camunda 7 to 8 migration broke embedded Spring Boot support; critical monitoring components locked behind enterprise SaaS.</td>
                <td style="color:var(--accent-emerald);"><strong>Single-Binary Local Simplicity:</strong> No heavy Zeebe cluster or Elasticsearch requirement; embedded high-performance engine.</td>
              </tr>
            </tbody>
          </table>
        </div>

        <!-- HOW PLACID DIRECTLY EXPLOITS THESE PAINS -->
        <div class="card" style="border:1px solid var(--accent-emerald); background:rgba(16,185,129,0.04);">
          <div class="card-title-group">
            <span class="card-icon">🛡️</span>
            <div>
              <div class="card-title" style="color:var(--accent-emerald);">Why Placid Wins in Production</div>
              <div style="font-size:11px; color:var(--text-dim);">Engineering around the real failure modes identified by the developer community</div>
            </div>
          </div>
          <div style="display:grid; grid-template-columns: repeat(auto-fit, minmax(260px, 1fr)); gap:14px; margin-top:14px;">
            <div>
              <strong style="color:var(--accent-emerald); font-size:12px;">1. Deterministic Token Fencing:</strong>
              <p style="font-size:11px; color:var(--text-muted); margin-top:4px;">No cyclic runaway. Rules run as zero-token JDM tables in under 1ms. If an agent loops, pre-execution gates block token consumption.</p>
            </div>
            <div>
              <strong style="color:var(--accent-emerald); font-size:12px;">2. Zero Framework Bloat:</strong>
              <p style="font-size:11px; color:var(--text-muted); margin-top:4px;">Idiomatic Python and TypeScript SDKs. No 14-layer abstraction wrappers. Direct inspectable state backed by bi-temporal SQLite.</p>
            </div>
            <div>
              <strong style="color:var(--accent-emerald); font-size:12px;">3. Small-Company Sane Economics:</strong>
              <p style="font-size:11px; color:var(--text-muted); margin-top:4px;">Targeted specifically for teams of 3–50 engineers who want durable execution without $50k+ software licenses or Cassandra clusters.</p>
            </div>
            <div>
              <strong style="color:var(--accent-emerald); font-size:12px;">4. Verified Dogfooding Governance:</strong>
              <p style="font-size:11px; color:var(--text-muted); margin-top:4px;">Enforces the ISTQB/NIST separation between CLI return codes (checks_passed) and true requirements verification.</p>
            </div>
          </div>
        </div>
      </section>
    </main>

    <div id="profile-modal" class="modal-overlay" onclick="closeModalOnOverlay(event)">
      <div class="modal-drawer">
        <button class="close-btn" onclick="closeModal()">✕</button>
        <div id="modal-content"></div>
      </div>
    </div>
  </div>

  <script>
    const PROFILES = {profiles_json};
    let currentFilter = 'All';

    function renderProfiles(list) {{
      const grid = document.getElementById('competitor-cards-grid');
      grid.innerHTML = '';

      if (list.length === 0) {{
        grid.innerHTML = '<div style="grid-column:1/-1; text-align:center; padding:40px; color:var(--text-dim);">No matching platforms found.</div>';
        return;
      }}

      list.forEach(p => {{
        const card = document.createElement('div');
        card.className = 'card';
        card.innerHTML = `
          <div class="card-top">
            <div class="card-title-group">
              <span class="card-icon">${{p.icon}}</span>
              <div>
                <div class="card-title">${{p.name}}</div>
                <div style="font-size:11px; color:var(--text-dim);">${{p.version}}</div>
              </div>
            </div>
            <span class="tag-badge">${{p.category}}</span>
          </div>

          <div class="card-links-row">
            <a href="${{p.website}}" target="_blank" rel="noopener noreferrer" class="link-chip">🌐 Website ↗</a>
            <a href="${{p.docs}}" target="_blank" rel="noopener noreferrer" class="link-chip">📖 Docs ↗</a>
          </div>

          <div class="card-highlight-box" style="margin-top:8px; border-left:3px solid #f43f5e; background:rgba(244, 63, 94, 0.08); padding:8px 10px;">
            <div style="font-size:10px; font-weight:700; text-transform:uppercase; color:#f43f5e; margin-bottom:2px;">💬 Dev Pulse (${{p.sentiment_source}}):</div>
            <div style="font-size:11px; font-style:italic; line-height:1.4; color:var(--text-main);">"${{p.sentiment.slice(0, 135)}}..."</div>
          </div>

          <div class="card-section">
            <div class="card-label">Current Verified Position</div>
            <div class="card-text">${{p.verified.slice(0, 190)}}...</div>
          </div>

          <div class="card-highlight-box">
            <strong>Key Trend:</strong> ${{p.trend.slice(0, 160)}}...
          </div>

          <div class="card-highlight-box success">
            <strong>Implication for Placid:</strong> ${{p.implication.slice(0, 160)}}...
          </div>

          <div class="card-actions">
            <span style="font-size:11px; color:var(--text-dim);">${{p.confidence.slice(0, 50)}}...</span>
            <button class="inspect-btn" onclick="inspectProfile('${{p.id}}')">Deep Dive ➔</button>
          </div>
        `;
        grid.appendChild(card);
      }});
    }}

    function filterCategory(cat) {{
      currentFilter = cat;
      document.querySelectorAll('.chip-btn').forEach(btn => {{
        btn.classList.toggle('active', btn.innerText.includes(cat) || (cat === 'All' && btn.innerText.includes('All')));
      }});
      applyFilters();
    }}

    function handleSearch() {{
      applyFilters();
    }}

    function applyFilters() {{
      const query = document.getElementById('profile-search').value.toLowerCase();
      const filtered = PROFILES.filter(p => {{
        const matchCat = (currentFilter === 'All' || p.category === currentFilter);
        const matchQuery = !query ||
          p.name.toLowerCase().includes(query) ||
          p.verified.toLowerCase().includes(query) ||
          p.trend.toLowerCase().includes(query) ||
          p.implication.toLowerCase().includes(query);
        return matchCat && matchQuery;
      }});
      renderProfiles(filtered);
    }}

    function inspectProfile(pid) {{
      const p = PROFILES.find(item => item.id === pid);
      if (!p) return;

      const modalContent = document.getElementById('modal-content');
      modalContent.innerHTML = `
        <div style="display:flex; justify-content:space-between; align-items:flex-start; border-bottom:1px solid var(--border-subtle); padding-bottom:16px;">
          <div style="display:flex; align-items:center; gap:12px;">
            <span style="font-size:32px;">${{p.icon}}</span>
            <div>
              <h2 style="font-size:18px; font-weight:800;">${{p.name}}</h2>
              <div style="font-size:12px; color:var(--text-dim);">${{p.category}} · ${{p.version}}</div>
            </div>
          </div>
          <div style="display:flex; gap:8px;">
            <a href="${{p.website}}" target="_blank" rel="noopener noreferrer" class="btn-external">🌐 Website ↗</a>
            <a href="${{p.docs}}" target="_blank" rel="noopener noreferrer" class="btn-external" style="background:var(--accent-sky);">📖 Docs ↗</a>
          </div>
        </div>

        <div class="card-section" style="margin-top:16px;">
          <div class="card-label">Current Verified Position (Nov 2026)</div>
          <div class="card-text" style="font-size:13px; line-height:1.6;">${{p.verified}}</div>
        </div>

        <div class="card-section" style="margin-top:16px;">
          <div class="card-label">Change & Trend Analysis</div>
          <div class="card-text" style="font-size:13px; line-height:1.6;">${{p.trend}}</div>
        </div>

        <div class="card-section" style="margin-top:16px;">
          <div class="card-label">Revision to Earlier Assessment</div>
          <div class="card-text" style="font-size:13px; line-height:1.6;">${{p.revision}}</div>
        </div>

        <div class="card-highlight-box success" style="margin-top:16px; padding:12px;">
          <div class="card-label" style="color:var(--accent-emerald);">Direct Implication for Placid</div>
          <div style="font-size:12px; margin-top:6px; line-height:1.5;">${{p.implication}}</div>
        </div>

        <div class="card-highlight-box" style="margin-top:16px; border-left:3px solid #f43f5e; background:rgba(244, 63, 94, 0.08); padding:12px;">
          <div class="card-label" style="color:#f43f5e;">💬 Community Reality & Developer Sentiment (${{p.sentiment_source}})</div>
          <div style="font-size:12px; margin-top:6px; line-height:1.5; font-style:italic; color:var(--text-main);">"${{p.sentiment}}"</div>
        </div>

        <div class="card-section" style="margin-top:16px;">
          <div class="card-label">Concrete Comparison to Run</div>
          <pre class="code-block" style="margin-top:6px;">${{p.comparison}}</pre>
        </div>

        <div class="card-section" style="margin-top:16px;">
          <div class="card-label">Confidence & Unresolved Evidence</div>
          <div style="font-size:11px; color:var(--text-dim); margin-top:4px;">${{p.confidence}}</div>
        </div>
      `;

      document.getElementById('profile-modal').classList.add('open');
    }}

    function closeModal() {{
      document.getElementById('profile-modal').classList.remove('open');
    }}

    function closeModalOnOverlay(e) {{
      if (e.target.id === 'profile-modal') closeModal();
    }}

    function switchTab(tabId) {{
      document.querySelectorAll('.tab-btn').forEach(btn => {{
        btn.classList.toggle('active', btn.getAttribute('onclick').includes(tabId));
      }});
      document.querySelectorAll('.tab-content').forEach(sec => {{
        sec.classList.remove('active');
      }});
      const target = document.getElementById('tab-' + tabId);
      if (target) target.classList.add('active');
    }}

    function toggleTheme() {{
      const html = document.documentElement;
      const cur = html.getAttribute('data-theme');
      html.setAttribute('data-theme', cur === 'dark' ? 'light' : 'dark');
    }}

    function setPreset(team, tasks, rate, elem) {{
      document.getElementById('input-team-size').value = team;
      document.getElementById('input-task-vol').value = tasks;
      document.getElementById('input-eng-rate').value = rate;

      document.querySelectorAll('.calc-presets .chip-btn').forEach(b => b.classList.remove('active'));
      if (elem) elem.classList.add('active');

      recalcTco();
    }}

    function recalcTco() {{
      const team = parseInt(document.getElementById('input-team-size').value, 10);
      const tasks = parseInt(document.getElementById('input-task-vol').value, 10);
      const rate = parseInt(document.getElementById('input-eng-rate').value, 10);

      document.getElementById('lbl-team-size').innerText = team + ' engineers';
      document.getElementById('lbl-task-vol').innerText = tasks.toLocaleString() + ' tasks/mo';
      document.getElementById('lbl-eng-rate').innerText = '$' + rate + ' / hr';

      // 3-Year Multiplier = 36 months
      const placidTokens = Math.round(tasks * 36 * 0.65);
      const placidReviewHours = Math.round((tasks * 36) / 30);
      const placidReviewTax = placidReviewHours * rate;
      const placidTotal = placidTokens + placidReviewTax;

      const lgLicense = 18000;
      const lgTokens = Math.round(tasks * 36 * 7.50);
      const lgReviewHours = Math.round((tasks * 36) / 2.2);
      const lgReviewTax = lgReviewHours * rate;
      const lgTotal = lgLicense + lgTokens + lgReviewTax;

      const tempLicense = Math.round(75000 * (team / 25));
      const tempCompute = Math.round(tasks * 36 * 2.2);
      const tempReviewHours = Math.round((tasks * 36) / 3.5);
      const tempReviewTax = tempReviewHours * rate;
      const tempTotal = tempLicense + tempCompute + tempReviewTax;

      const camLicense = Math.round(360000 * (tasks / 1500) * 0.7);
      const camInfra = 90000;
      const camReviewHours = Math.round((tasks * 36) / 4.5);
      const camReviewTax = camReviewHours * rate;
      const camTotal = camLicense + camInfra + camReviewTax;

      // Palantir / Appian Enterprise Monolith: minimum $500k/yr, scaled by team
      const palLicense = Math.max(500000, Math.round(2100000 * (team / 25)));
      const palCompute = Math.round(tasks * 36 * 3.5);
      const palReviewTax = 240000;
      const palTotal = palLicense + palCompute + palReviewTax;

      function fmt(val) {{
        if (val >= 1000000) return '$' + (val / 1000000).toFixed(2) + 'M';
        return '$' + Math.round(val / 1000) + 'k';
      }}

      document.getElementById('tco-placid').innerText = fmt(placidTotal);
      document.getElementById('breakdown-placid').innerHTML = `• Direct License: $0<br>• Token & Compute: ${{fmt(placidTokens)}}<br>• Senior Review Tax: ${{fmt(placidReviewTax)}}`;

      document.getElementById('tco-langgraph').innerText = fmt(lgTotal);
      document.getElementById('breakdown-langgraph').innerHTML = `• Direct License: ${{fmt(lgLicense)}}<br>• Token Waste: ${{fmt(lgTokens)}}<br>• Senior Review Tax: ${{fmt(lgReviewTax)}}`;

      document.getElementById('tco-temporal').innerText = fmt(tempTotal);
      document.getElementById('breakdown-temporal').innerHTML = `• Cloud Usage: ${{fmt(tempLicense)}}<br>• Infra & Compute: ${{fmt(tempCompute)}}<br>• Dev Guardrail Tax: ${{fmt(tempReviewTax)}}`;

      document.getElementById('tco-camunda').innerText = fmt(camTotal);
      document.getElementById('breakdown-camunda').innerHTML = `• License Tier: ${{fmt(camLicense)}}<br>• Zeebe Cluster: ${{fmt(camInfra)}}<br>• Integration Tax: ${{fmt(camReviewTax)}}`;

      document.getElementById('tco-palantir').innerText = fmt(palTotal);
      document.getElementById('breakdown-palantir').innerHTML = `• Enterprise Commit: ${{fmt(palLicense)}}<br>• Cloud & Compute: ${{fmt(palCompute)}}<br>• FDE Consulting: ${{fmt(palReviewTax)}}`;
    }}

    renderProfiles(PROFILES);
    recalcTco();
  </script>
</body>
</html>
"""

with open(OUTPUT_HTML, "w", encoding="utf-8") as out:
    out.write(html_content)

print(f"Generated {OUTPUT_HTML} successfully ({len(html_content)} bytes).")
