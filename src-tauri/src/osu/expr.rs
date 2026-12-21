/// A tiny evaluator for osu!-memory style address expressions such as
/// `[[[Ruleset + 0x68] + 0x38] + 0x88]`. `[X]` dereferences a 32-bit pointer at X;
/// `+` and `-` are address arithmetic.

#[derive(Debug, Clone)]
pub enum Node {
    Num(i64),
    Var(String),
    Deref(Box<Node>),
    Add(Box<Node>, Box<Node>),
    Sub(Box<Node>, Box<Node>),
}

struct Parser<'a> {
    s: &'a [u8],
    i: usize,
}

impl<'a> Parser<'a> {
    fn skip_ws(&mut self) {
        while self.i < self.s.len() && (self.s[self.i] as char).is_whitespace() {
            self.i += 1;
        }
    }

    fn peek(&mut self) -> Option<u8> {
        self.skip_ws();
        self.s.get(self.i).copied()
    }

    fn parse_add(&mut self) -> Option<Node> {
        let mut left = self.parse_atom()?;
        loop {
            match self.peek() {
                Some(b'+') => {
                    self.i += 1;
                    let right = self.parse_atom()?;
                    left = Node::Add(Box::new(left), Box::new(right));
                }
                Some(b'-') => {
                    self.i += 1;
                    let right = self.parse_atom()?;
                    left = Node::Sub(Box::new(left), Box::new(right));
                }
                _ => break,
            }
        }
        Some(left)
    }

    fn parse_atom(&mut self) -> Option<Node> {
        let c = self.peek()?;
        if c == b'[' {
            self.i += 1;
            let inner = self.parse_add()?;
            if self.peek()? != b']' {
                return None;
            }
            self.i += 1;
            return Some(Node::Deref(Box::new(inner)));
        }
        if c.is_ascii_digit() {
            let start = self.i;
            while self.i < self.s.len() && (self.s[self.i] as char).is_ascii_alphanumeric() {
                self.i += 1;
            }
            let text = std::str::from_utf8(&self.s[start..self.i]).ok()?;
            let val = if let Some(hex) = text.strip_prefix("0x").or_else(|| text.strip_prefix("0X")) {
                i64::from_str_radix(hex, 16).ok()?
            } else {
                text.parse::<i64>().ok()?
            };
            return Some(Node::Num(val));
        }
        if c.is_ascii_alphabetic() || c == b'_' {
            let start = self.i;
            while self.i < self.s.len()
                && ((self.s[self.i] as char).is_ascii_alphanumeric() || self.s[self.i] == b'_')
            {
                self.i += 1;
            }
            let name = std::str::from_utf8(&self.s[start..self.i]).ok()?;
            return Some(Node::Var(name.to_string()));
        }
        None
    }
}

impl Node {
    pub fn parse(input: &str) -> Option<Node> {
        let mut p = Parser {
            s: input.as_bytes(),
            i: 0,
        };
        let node = p.parse_add()?;
        p.skip_ws();
        if p.i == p.s.len() {
            Some(node)
        } else {
            None
        }
    }

    pub fn eval(
        &self,
        get_var: &dyn Fn(&str) -> Option<i64>,
        deref: &dyn Fn(usize) -> Option<u32>,
    ) -> Option<i64> {
        match self {
            Node::Num(v) => Some(*v),
            Node::Var(name) => get_var(name),
            Node::Deref(inner) => {
                let addr = inner.eval(get_var, deref)?;
                if addr < 0x10000 {
                    return None;
                }
                deref(addr as usize).map(|v| v as i64)
            }
            Node::Add(a, b) => a.eval(get_var, deref)?.checked_add(b.eval(get_var, deref)?),
            Node::Sub(a, b) => a.eval(get_var, deref)?.checked_sub(b.eval(get_var, deref)?),
        }
    }
}
