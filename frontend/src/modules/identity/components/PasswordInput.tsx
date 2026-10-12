import { Eye, EyeOff } from 'lucide-react'
import { useState, type InputHTMLAttributes } from 'react'
import { Button } from '@/ui/Button'
import { cn } from '@/core/lib/cn'

/** Password field with a show/hide toggle. */
export function PasswordInput({ className, ...rest }: Omit<InputHTMLAttributes<HTMLInputElement>, 'type'>) {
  const [show, setShow] = useState(false)
  return (
    <div className="input-group">
      <input className={cn('input pr-11!', className)} type={show ? 'text' : 'password'} {...rest} />
      <div className="addon">
        <Button variant="ghost" size="sm" icon aria-label={show ? 'Hide password' : 'Show password'} onClick={() => setShow((s) => !s)}>
          {show ? <EyeOff size={15} /> : <Eye size={15} />}
        </Button>
      </div>
    </div>
  )
}
