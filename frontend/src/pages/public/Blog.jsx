import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { ArrowLeft } from "lucide-react";
import { api, fmtDate } from "@/lib/api";
import { EmptyState, Loader } from "@/components/common";

export function BlogList() {
  const [posts, setPosts] = useState(null);
  useEffect(() => { api.get("/blog").then((r) => setPosts(r.data)); }, []);
  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-16" data-testid="blog-page">
      <p className="eyebrow">Blog</p>
      <h1 className="font-display text-4xl sm:text-5xl font-bold tracking-tight mt-3">Notes from RayCollab</h1>
      <div className="mt-12 space-y-4">
        {!posts && <Loader />}
        {posts?.length === 0 && <EmptyState title="No posts yet" />}
        {posts?.map((p) => (
          <Link key={p.id} to={`/blog/${p.slug}`} className="block surface surface-hover p-7" data-testid={`blog-post-${p.slug}`}>
            <p className="text-xs font-mono text-slate-500">{fmtDate(p.created_at)} · {p.author}</p>
            <p className="font-display text-2xl font-semibold mt-2">{p.title}</p>
            <p className="text-slate-400 mt-2">{p.excerpt}</p>
          </Link>
        ))}
      </div>
    </div>
  );
}

export function BlogPost() {
  const { slug } = useParams();
  const [post, setPost] = useState(null);
  const [missing, setMissing] = useState(false);
  useEffect(() => { api.get(`/blog/${slug}`).then((r) => setPost(r.data)).catch(() => setMissing(true)); }, [slug]);
  return (
    <article className="max-w-3xl mx-auto px-4 sm:px-6 py-16" data-testid="blog-post-page">
      <Link to="/blog" className="text-sm text-slate-400 hover:text-white inline-flex items-center gap-2"><ArrowLeft className="h-4 w-4" />All posts</Link>
      {missing && <EmptyState title="Post not found" />}
      {!post && !missing && <Loader />}
      {post && (
        <>
          <p className="text-xs font-mono text-slate-500 mt-8">{fmtDate(post.created_at)} · {post.author}</p>
          <h1 className="font-display text-4xl sm:text-5xl font-bold tracking-tight mt-3">{post.title}</h1>
          <div className="mt-10 space-y-5 text-slate-300 leading-relaxed">{post.body.split("\n\n").map((p, i) => <p key={i}>{p}</p>)}</div>
        </>
      )}
    </article>
  );
}
