'use client';

import dynamic from 'next/dynamic';

// Чат туслах, апп суулгах санал — хуудасны эхний ачаалалтыг удаашруулахгүйн тулд дараа нь татна.
const EsellerAssistant = dynamic(() => import('@/components/chat/EsellerAssistant'), { ssr: false });
const InstallPrompt = dynamic(() => import('@/components/pwa/InstallPrompt'), { ssr: false });

export default function LazyGlobalWidgets() {
  return (
    <>
      <InstallPrompt />
      <EsellerAssistant />
    </>
  );
}
