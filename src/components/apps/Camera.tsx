import React, { useEffect, useRef, useState } from 'react';
import { Camera as CameraIcon, SwitchCamera, Video } from 'lucide-react';

export function CameraApp() {
  const videoRef = useRef<HTMLVideoElement>(null);
  const [hasPermission, setHasPermission] = useState<boolean | null>(null);
  const [facingMode, setFacingMode] = useState<'user' | 'environment'>('environment');

  useEffect(() => {
    let stream: MediaStream | null = null;

    const startCamera = async () => {
      try {
        stream = await navigator.mediaDevices.getUserMedia({ 
          video: { facingMode } 
        });
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
        }
        setHasPermission(true);
      } catch (err) {
        console.error("Camera access denied or unavailable", err);
        setHasPermission(false);
      }
    };

    startCamera();

    return () => {
      if (stream) {
        stream.getTracks().forEach(track => track.stop());
      }
    };
  }, [facingMode]);

  const toggleCamera = () => {
    setFacingMode(prev => prev === 'environment' ? 'user' : 'environment');
  };

  return (
    <div className="flex-1 bg-black flex flex-col h-full overflow-hidden relative">
      {/* Viewfinder */}
      <div className="flex-1 relative bg-zinc-900 flex items-center justify-center overflow-hidden">
        {hasPermission === false ? (
          <div className="text-center text-zinc-500 p-6">
            <CameraIcon size={48} className="mx-auto mb-4 opacity-50" />
            <p>Camera access denied or unavailable</p>
          </div>
        ) : (
          <video 
            ref={videoRef}
            autoPlay
            playsInline
            muted
            className={`min-w-full min-h-full object-cover ${facingMode === 'user' ? 'scale-x-[-1]' : ''}`}
          />
        )}
      </div>

      {/* Controls */}
      <div className="h-32 bg-black bg-opacity-80 backdrop-blur-md flex items-center justify-evenly px-6 pb-4">
        <button className="w-12 h-12 rounded-full bg-zinc-800 flex items-center justify-center text-white active:scale-95 transition-transform">
          <Video size={24} />
        </button>
        
        <button className="w-16 h-16 rounded-full border-4 border-white flex items-center justify-center active:scale-95 transition-transform">
          <div className="w-12 h-12 bg-white rounded-full"></div>
        </button>

        <button 
          onClick={toggleCamera}
          className="w-12 h-12 rounded-full bg-zinc-800 flex items-center justify-center text-white active:scale-95 transition-transform"
        >
          <SwitchCamera size={24} />
        </button>
      </div>
    </div>
  );
}
