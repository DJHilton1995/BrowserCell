/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useState } from 'react';
import { Phone } from './components/Phone';
import { AppId } from './types';

export default function App() {
  const [currentApp, setCurrentApp] = useState<AppId>('home');

  return (
    <div className="min-h-screen bg-neutral-900 flex items-center justify-center p-8 font-sans">
      <Phone currentApp={currentApp} setCurrentApp={setCurrentApp} />
    </div>
  );
}
