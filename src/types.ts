export type AppId = 
  | 'home'
  | 'hardwall'
  | 'texty'
  | 'joeypalmaai'
  | 'phone'
  | 'browser'
  | 'settings'
  | 'calculator'
  | 'camera';

export interface PhoneApp {
  id: AppId;
  name: string;
  icon: any; // Lucide icon
  color: string;
}
