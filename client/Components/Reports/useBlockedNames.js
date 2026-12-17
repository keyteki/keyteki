import { useMemo } from 'react';
import { useSelector } from 'react-redux';

import { useGetBlockListQuery } from '../../redux/api';

export const useBlockedNames = () => {
    const username = useSelector((state) => state.account.user?.username);
    const { data } = useGetBlockListQuery(username, { skip: !username });
    const blockList = username ? data?.blockList : undefined;
    const formerNames = useSelector((state) => state.user.blockedFormerNames);

    return useMemo(() => {
        const names = (blockList || []).filter(Boolean).map((name) => name.toLowerCase());

        return new Set([...names, ...names.flatMap((name) => formerNames?.[name] || [])]);
    }, [blockList, formerNames]);
};
