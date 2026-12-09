import { ArrowUp } from 'lucide-react';

import Magnet from '@/components/reactbits/Magnet';
import StarBorder from '@/components/reactbits/StarBorder';

export default function ReturnToOriginButton() {
  return (
    <Magnet strength={0.18}>
      <StarBorder
        onClick={() => {
          window.dispatchEvent(new CustomEvent('blackhole:return-to-origin'));
          window.scrollTo({ top: 0, behavior: 'smooth' });
        }}
        ariaLabel="回到视界起点"
      >
        <ArrowUp className="h-3.5 w-3.5" aria-hidden="true" />
        <span>回到视界起点</span>
      </StarBorder>
    </Magnet>
  );
}
