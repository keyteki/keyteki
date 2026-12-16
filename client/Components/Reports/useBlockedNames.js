import { useMemo } from 'react';
import { useSelector } from 'react-redux';

import { useGetBlockListQuery } from '../../redux/api';

export const useBlockedNames = () => {
    const username = useSelector((state) => state.account.user?.username);
    useGetBlockListQuery(username, { skip: !username });
    const blockList = useSelector((state) => state.user.blockList);

    return useMemo(
        () => new Set((username ? blockList || [] : []).map((name) => name.toLowerCase())),
        [blockList, username]
    );
};
