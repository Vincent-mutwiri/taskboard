import { redirect } from 'next/navigation';

interface PageProps {
    params: Promise<{ projectId: string }>;
}

export default async function ProjectDocsPage({ params }: PageProps) {
    const { projectId } = await params;
    redirect(`/docs?project=${projectId}`);
}
