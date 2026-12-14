/** The few GitHub REST calls the reviewer needs, with fetch. */

import type { IssueComment } from "./ledger";

export interface Pull {
  number: number;
  title: string;
  body: string | null;
  draft: boolean;
  state: string;
  head: { sha: string; ref: string; repo: { full_name: string } | null };
  base: { sha: string; ref: string };
  user: { login: string; type: string } | null;
  labels: { name: string }[];
}

export class GitHub {
  constructor(
    readonly repo: string,
    private readonly token: string | null,
  ) {}

  private async request<T>(method: string, path: string, body?: unknown): Promise<{ data: T; next: string | null }> {
    const url = path.startsWith("https://") ? path : `https://api.github.com${path}`;
    const res = await fetch(url, {
      method,
      headers: {
        accept: "application/vnd.github+json",
        "x-github-api-version": "2022-11-28",
        "user-agent": "shredstack-pr-review",
        ...(this.token ? { authorization: `Bearer ${this.token}` } : {}),
        ...(body ? { "content-type": "application/json" } : {}),
      },
      body: body ? JSON.stringify(body) : undefined,
    });
    if (!res.ok) {
      const text = await res.text().catch(() => "");
      throw new Error(`GitHub ${method} ${path} failed: ${res.status} ${text.slice(0, 300)}`);
    }
    const link = res.headers.get("link") ?? "";
    const next = /<([^>]+)>;\s*rel="next"/.exec(link)?.[1] ?? null;
    const data = (res.status === 204 ? null : await res.json()) as T;
    return { data, next };
  }

  private async paginate<T>(path: string): Promise<T[]> {
    const all: T[] = [];
    let next: string | null = `${path}${path.includes("?") ? "&" : "?"}per_page=100`;
    while (next) {
      const page: { data: T[]; next: string | null } = await this.request<T[]>("GET", next);
      all.push(...page.data);
      next = page.next;
    }
    return all;
  }

  async pull(n: number): Promise<Pull> {
    return (await this.request<Pull>("GET", `/repos/${this.repo}/pulls/${n}`)).data;
  }

  /** PR conversation comments (issue comments). */
  issueComments(n: number): Promise<IssueComment[]> {
    return this.paginate<IssueComment>(`/repos/${this.repo}/issues/${n}/comments`);
  }

  /** Inline review comments, which can also acknowledge a finding by id. */
  reviewComments(n: number): Promise<IssueComment[]> {
    return this.paginate<IssueComment>(`/repos/${this.repo}/pulls/${n}/comments`);
  }

  async createComment(n: number, body: string): Promise<void> {
    await this.request("POST", `/repos/${this.repo}/issues/${n}/comments`, { body });
  }

  async updateComment(id: number, body: string): Promise<void> {
    await this.request("PATCH", `/repos/${this.repo}/issues/comments/${id}`, { body });
  }

  async removeLabel(n: number, name: string): Promise<void> {
    await this.request("DELETE", `/repos/${this.repo}/issues/${n}/labels/${encodeURIComponent(name)}`).catch((e: Error) => {
      if (!/ 404 /.test(e.message)) throw e;
    });
  }
}
