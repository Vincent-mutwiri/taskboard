import { redirect } from 'next/navigation';

interface PageProps {
    params: Promise<{ projectId: string; slug: string[] }>;
}

export default async function ProjectDocSlugPage({ params }: PageProps) {
    const { projectId, slug } = await params;
    redirect(`/docs?project=${projectId}&path=${slug.join('/')}`);
}
