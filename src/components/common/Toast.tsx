import { useStore } from '../../lib/createStore';
import { toastStore } from '../../lib/toast';

/** The short confirmation message at the bottom of the screen. */
export function Toast() {
  const { message, visible } = useStore(toastStore);
  return (
    <div className={visible ? 'toast show' : 'toast'} id="toast" role="status">
      {message}
    </div>
  );
}
