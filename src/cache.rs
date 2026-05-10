use crate::agent::{RLAgent, RLState};

#[derive(Clone, Copy, Debug, PartialEq, Eq, Hash)]
pub enum AccessType {
    Read,
    Write,
    Instruction,
    None,
}

#[derive(Clone, Debug, PartialEq, Eq)]
pub struct CacheBlock {
    pub valid: bool,
    pub tag: u64,
    pub pc_of_alloc: u64,
    pub last_access_type: AccessType,
}

impl Default for CacheBlock {
    fn default() -> Self {
        Self {
            valid: false,
            tag: 0,
            pc_of_alloc: 0,
            last_access_type: AccessType::None,
        }
    }
}

#[derive(Clone, Debug)]
pub struct CacheSet {
    pub blocks: Vec<CacheBlock>,
    pub ways: usize,
}

impl CacheSet {
    pub fn new(ways: usize) -> Self {
        Self {
            blocks: vec![CacheBlock::default(); ways],
            ways,
        }
    }
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum CacheDecision {
    Hit,
    MissFill { way: usize },
    MissBypass,
}

#[derive(Debug)]
pub struct Cache {
    pub sets: Vec<CacheSet>,
    num_sets: usize,
    pub ways: usize,
    block_size: u64,
}

impl Cache {
    pub fn new(num_sets: usize, ways: usize, block_size: u64) -> Self {
        assert!(num_sets > 0, "num_sets must be greater than zero");
        assert!(ways > 0, "ways must be greater than zero");
        assert!(block_size > 0, "block_size must be greater than zero");

        Self {
            sets: (0..num_sets).map(|_| CacheSet::new(ways)).collect(),
            num_sets,
            ways,
            block_size,
        }
    }

    pub fn decode_address(&self, address: u64) -> (usize, u64) {
        let block_number = address / self.block_size;
        let set_index = (block_number % self.num_sets as u64) as usize;
        let tag = block_number / self.num_sets as u64;
        (set_index, tag)
    }

    pub fn contains(&self, address: u64) -> bool {
        let (set_index, tag) = self.decode_address(address);
        self.sets[set_index]
            .blocks
            .iter()
            .any(|block| block.valid && block.tag == tag)
    }

    pub fn access(
        &mut self,
        address: u64,
        pc: u64,
        access_type: AccessType,
        agent: &mut RLAgent,
    ) -> CacheDecision {
        let (set_index, tag) = self.decode_address(address);
        let set = &mut self.sets[set_index];

        if let Some(block) = set
            .blocks
            .iter_mut()
            .find(|block| block.valid && block.tag == tag)
        {
            block.last_access_type = access_type;
            return CacheDecision::Hit;
        }

        let state = RLState::from_set(pc, access_type, &set.blocks);
        match agent.choose_action(&state) {
            Some(way) => {
                assert!(way < self.ways, "agent returned out-of-range way");
                set.blocks[way] = CacheBlock {
                    valid: true,
                    tag,
                    pc_of_alloc: pc,
                    last_access_type: access_type,
                };
                CacheDecision::MissFill { way }
            }
            None => CacheDecision::MissBypass,
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::agent::RLAgent;

    #[test]
    fn cache_hit_after_fill() {
        let mut cache = Cache::new(1, 2, 64);
        let mut agent = RLAgent::new(2, 0.0, 0.1, 0.9);
        let state = RLState::from_set(10, AccessType::Read, &cache.sets[0].blocks);
        agent.set_q_values_for_state(state, vec![10.0, 0.0, -1.0]);

        let first = cache.access(0x1000, 10, AccessType::Read, &mut agent);
        assert_eq!(first, CacheDecision::MissFill { way: 0 });

        let second = cache.access(0x1000, 11, AccessType::Write, &mut agent);
        assert_eq!(second, CacheDecision::Hit);
    }

    #[test]
    fn cache_bypass_does_not_insert() {
        let mut cache = Cache::new(1, 2, 64);
        let mut agent = RLAgent::new(2, 0.0, 0.1, 0.9);
        let state = RLState::from_set(44, AccessType::Read, &cache.sets[0].blocks);
        agent.set_q_values_for_state(state, vec![0.0, 0.0, 2.0]);

        let decision = cache.access(0x2200, 44, AccessType::Read, &mut agent);
        assert_eq!(decision, CacheDecision::MissBypass);
        assert!(!cache.contains(0x2200));
    }
}
