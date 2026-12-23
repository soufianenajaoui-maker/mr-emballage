'use client';
import { useParams } from 'next/navigation';
import { ProductEditor } from '@/components/ProductEditor';

export default function ProductPage() {
  const { id } = useParams<{ id: string }>();
  return <ProductEditor key={id} id={id === 'new' ? null : id} />;
}
