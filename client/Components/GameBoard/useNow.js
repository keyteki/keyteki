import { useEffect, useState } from 'react';
import { serverNow } from '../../clockSync';

export const tickMs = 200;

const useNow = (ticking) => {
    const [now, setNow] = useState(serverNow);
    useEffect(() => {
        if (!ticking) {
            return;
        }
        setNow(serverNow());
        const timer = setInterval(() => setNow(serverNow()), tickMs);
        return () => clearInterval(timer);
    }, [ticking]);
    return now;
};

export default useNow;
