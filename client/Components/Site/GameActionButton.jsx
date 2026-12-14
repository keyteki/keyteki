import React, { forwardRef } from 'react';
import classNames from 'classnames';
import { Spinner } from '@heroui/react';
import Button from './Button';

export const gameActionClass = (quiet = false) =>
    classNames(
        'min-w-0 gap-1 rounded border font-medium transition-[background-color,border-color,color] duration-150 data-[disabled=true]:opacity-40',
        quiet
            ? 'border-edge bg-quiet text-ink data-[hovered=true]:bg-quiet-hover data-[pressed=true]:bg-quiet-hover'
            : 'border-action bg-panel/80 text-action-fg data-[hovered=true]:bg-action-wash data-[pressed=true]:bg-action-wash data-[focus-visible=true]:border-action'
    );

const GameActionButton = forwardRef(function GameActionButton(
    { quiet = false, className, isPending = false, children, ...props },
    ref
) {
    return (
        <Button
            ref={ref}
            variant='outline'
            {...props}
            isPending={isPending}
            className={classNames(gameActionClass(quiet), className)}
        >
            {isPending && <Spinner color='current' size='sm' />}
            {/* Browser translation moves bare text, and inserting the spinner before it then throws */}
            <span className='contents'>{children}</span>
        </Button>
    );
});

export default GameActionButton;
