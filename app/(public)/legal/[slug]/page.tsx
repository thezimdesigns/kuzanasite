import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getPage } from "@/components/public/cms-page";
import { LegalPage } from "@/components/public/legal-page";
import { isLegalSlug } from "@/lib/legal";

export async function generateMetadata({ params }: PageProps<"/legal/[slug]">): Promise<Metadata> {
  const { slug } = await params;
  if (!isLegalSlug(slug)) return {};
  const page = await getPage(slug);
  return { title: page?.title, description: page?.summary ?? undefined, alternates: { canonical: `/legal/${slug}` } };
}

export default async function Legal({ params }: PageProps<"/legal/[slug]">) {
  const { slug } = await params;
  if (!isLegalSlug(slug)) notFound();
  return <LegalPage slug={slug} />;
}
