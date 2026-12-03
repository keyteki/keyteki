import React, { useEffect, useId, useState } from 'react';
import { Dropdown, Label } from '@heroui/react';
import classNames from 'classnames';
import { faChevronDown, faChevronUp } from '@fortawesome/free-solid-svg-icons';
import { boardNavbarStore } from '../../boardLayoutStore';
import Icon from '../Icon';
import { navItemClassName } from './NavItem';

const NavDropdown = ({ title, items, trigger, triggerLabel, isCurrent, onAction }) => {
    const [isOpen, setIsOpen] = useState(false);
    const id = useId();
    useEffect(() => {
        boardNavbarStore.set(id, isOpen);
        return () => boardNavbarStore.set(id, false);
    }, [id, isOpen]);

    return (
        <Dropdown isOpen={isOpen} onOpenChange={setIsOpen}>
            <Dropdown.Trigger
                aria-label={triggerLabel}
                className={classNames(
                    'flex items-center gap-1.5 rounded-sm bg-transparent outline-none data-[focus-visible=true]:outline-2 data-[focus-visible=true]:outline-gold',
                    !trigger && navItemClassName,
                    !trigger && isCurrent && 'text-ink'
                )}
            >
                {trigger || (
                    <>
                        {title}
                        <Icon icon={isOpen ? faChevronUp : faChevronDown} className='text-xs' />
                    </>
                )}
            </Dropdown.Trigger>
            <Dropdown.Popover placement='bottom start' className='min-w-44'>
                <Dropdown.Menu
                    aria-label={title || triggerLabel}
                    onAction={(key) => onAction(String(key))}
                >
                    {items.map((item) => (
                        <Dropdown.Item key={item.key} id={item.key} textValue={item.label}>
                            <Label
                                className={classNames(
                                    'font-medium',
                                    item.isCurrent ? 'text-ink' : 'text-gold'
                                )}
                            >
                                {item.label}
                            </Label>
                        </Dropdown.Item>
                    ))}
                </Dropdown.Menu>
            </Dropdown.Popover>
        </Dropdown>
    );
};

export default NavDropdown;
